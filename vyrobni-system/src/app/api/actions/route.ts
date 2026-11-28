import { NextResponse } from "next/server";
import {
  ApiError,
  checkOrigin,
  fail,
  jsonBody,
  requireAdmin,
  requireManager,
  requireSession,
} from "@/lib/api";
import { actionSchema, type Action } from "@/lib/validation";
import { serviceClient } from "@/lib/supabase/server";
import { employeeEmail } from "@/lib/auth-identity";
import { validateRows } from "@/lib/csv";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { db, me } = await requireSession();
    const a = actionSchema.parse(await jsonBody(request)) as Action;
    let fn: string, args: Record<string, unknown>;
    switch (a.action) {
      case "complete":
        fn = "record_completion";
        args = { p_machine: a.machine, p_item: a.item, p_shift: a.shift };
        break;
      case "reopen":
        requireManager(me);
        fn = "record_completion";
        args = {
          p_machine: a.machine,
          p_item: a.item,
          p_reopen: true,
          p_reason: a.reason,
        };
        break;
      case "note":
        fn = "add_note";
        args = {
          p_machine: a.machine,
          p_position: a.position,
          p_content: a.content,
        };
        break;
      case "issue":
        fn = "report_issue";
        args = {
          p_machine: a.machine,
          p_position: a.position,
          p_section: a.section,
          p_item: a.item,
          p_description: a.description,
        };
        break;
      case "resolve":
        requireManager(me);
        fn = "resolve_issue";
        args = {
          p_id: a.id,
          p_status: a.status,
          p_cause: a.cause,
          p_resolution: a.resolution,
        };
        break;
      case "machine":
        requireManager(me);
        fn = "create_machine";
        args = { p_number: a.number, p_model: a.model, p_template: a.template };
        break;
      case "archive":
        requireManager(me);
        fn = "archive_machine";
        args = { p_id: a.id, p_archive: a.archive };
        break;
      case "template":
        requireAdmin(me);
        try {
          validateRows(a.rows);
        } catch (e) {
          throw new ApiError((e as Error).message);
        }
        fn = "save_template";
        args = {
          p_id: a.id,
          p_name: a.name,
          p_version: a.version,
          p_demo: a.demo,
          p_rows: a.rows,
        };
        break;
      case "publish":
        requireAdmin(me);
        fn = "publish_template";
        args = { p_id: a.id };
        break;
      case "profile":
        requireAdmin(me);
        fn = "manage_profile";
        args = { p_id: a.id, p_role: a.role, p_active: a.active };
        break;
      case "settings":
        requireAdmin(me);
        fn = "save_settings";
        args = { p_retention: a.retention, p_shifts: a.shifts };
        break;
      case "create-user": {
        requireAdmin(me);
        const service = serviceClient();
        const { data, error } = await service.auth.admin.createUser({
          email: employeeEmail(a.employee, process.env.AUTH_MAPPING_SECRET!),
          password: a.password,
          email_confirm: true,
        });
        if (error || !data.user)
          throw new ApiError(
            "Účet se nepodařilo vytvořit. Ověřte unikátnost osobního čísla a pravidla hesla.",
            409,
          );
        const { data: profileId, error: profileError } = await db.rpc(
          "register_profile",
          {
            p_auth: data.user.id,
            p_employee: a.employee,
            p_name: a.name,
            p_role: a.role,
          },
        );
        if (profileError) {
          await service.auth.admin.deleteUser(data.user.id);
          throw profileError;
        }
        return NextResponse.json({ ok: true, id: profileId });
      }
      case "reset-password": {
        requireAdmin(me);
        const { data: target, error } = await db
          .from("profiles")
          .select("*")
          .eq("id", a.id)
          .single();
        if (error || !target) throw new ApiError("Účet neexistuje.", 404);
        // Revoke application access for pre-existing JWTs BEFORE changing the Auth password.
        const { error: invalidateError } = await db.rpc("manage_profile", {
          p_id: a.id,
          p_role: target.role,
          p_active: target.is_active,
          p_invalidate: true,
        });
        if (invalidateError) throw invalidateError;
        const { error: authError } =
          await serviceClient().auth.admin.updateUserById(target.auth_user_id, {
            password: a.password,
          });
        if (authError)
          throw new ApiError(
            "Relace byly zneplatněny, ale heslo se nepodařilo změnit. Zopakujte obnovu.",
            502,
          );
        return NextResponse.json({ ok: true });
      }
    }
    const { data, error } = await db.rpc(fn, args);
    if (error) throw error;
    return NextResponse.json({ ok: true, id: data });
  } catch (e) {
    return fail(e);
  }
}
