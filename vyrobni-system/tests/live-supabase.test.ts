import { beforeAll, describe, it, expect } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { employeeEmail } from "../src/lib/auth-identity";
import { demoRows } from "../scripts/demo-plan";
// Explicitly opt in on a disposable Supabase, never on a production project.
const run = process.env.RUN_SUPABASE_TESTS === "1";
describe.skipIf(!run)(
  "Live Supabase Auth, PostgREST and multi-connection concurrency",
  () => {
    let admin: SupabaseClient,
      a: SupabaseClient,
      b: SupabaseClient,
      supervisor: SupabaseClient,
      template: string,
      machine: string,
      items: { id: string }[];
    beforeAll(async () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
      if (!local && process.env.DISPOSABLE_SUPABASE_TEST_URL !== url)
        throw new Error(
          "Remote live tests require DISPOSABLE_SUPABASE_TEST_URL to exactly match the isolated test project's URL.",
        );
      const service = createClient(
        url,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { persistSession: false } },
      );
      const secret = process.env.AUTH_MAPPING_SECRET!;
      const clients: SupabaseClient[] = [];
      const suffix = randomUUID().slice(0, 8);
      for (const [index, role] of [
        "ADMIN",
        "WORKER",
        "WORKER",
        "SUPERVISOR",
      ].entries()) {
        const employee = `test-${suffix}-${index}`,
          password = randomUUID() + "Aa1!";
        const email = employeeEmail(employee, secret);
        const { data, error } = await service.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });
        if (error || !data.user) throw error ?? new Error("No user");
        const { error: profileError } = await service
          .from("profiles")
          .insert({
            auth_user_id: data.user.id,
            employee_number: employee,
            display_name: `Fiktivní ${employee}`,
            role,
          });
        if (profileError) throw profileError;
        const client = createClient(
          url,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
        const { error: loginError } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (loginError) throw loginError;
        clients.push(client);
      }
      [admin, a, b, supervisor] = clients;
      const t = await admin.rpc("save_template", {
        p_id: null,
        p_name: `TEST-${suffix}`,
        p_version: 1,
        p_demo: true,
        p_rows: demoRows.slice(0, 5),
      });
      if (t.error) throw t.error;
      template = t.data;
      const published = await admin.rpc("publish_template", { p_id: template });
      if (published.error) throw published.error;
      const m = await supervisor.rpc("create_machine", {
        p_number: `TEST-${suffix}`,
        p_model: "DEMO",
        p_template: template,
      });
      if (m.error) throw m.error;
      machine = m.data;
      const positions = await admin
        .from("plan_positions")
        .select("id")
        .eq("template_id", template);
      if (positions.error) throw positions.error;
      const sections = await admin
        .from("plan_sections")
        .select("id")
        .in(
          "position_id",
          positions.data.map((p) => p.id),
        );
      if (sections.error) throw sections.error;
      const i = await admin
        .from("plan_items")
        .select("id")
        .in(
          "section_id",
          sections.data.map((s) => s.id),
        )
        .order("sort_order");
      if (i.error) throw i.error;
      items = i.data;
    });
    it("A: authentic users hand over sheets with preserved identity", async () => {
      for (const item of items.slice(0, 3)) {
        const r = await a.rpc("record_completion", {
          p_machine: machine,
          p_item: item.id,
          p_shift: "Ranní",
        });
        expect(r.error).toBeNull();
      }
      const r = await b.rpc("record_completion", {
        p_machine: machine,
        p_item: items[3].id,
        p_shift: "Odpolední",
      });
      expect(r.error).toBeNull();
      const history = await a
        .from("completion_events")
        .select("actor_user_id")
        .eq("machine_id", machine);
      expect(new Set(history.data?.map((e) => e.actor_user_id)).size).toBe(2);
    });
    it("E: independent HTTP connections race on one sheet", async () => {
      const results = await Promise.all(
        [a, b].map((client) =>
          client.rpc("record_completion", {
            p_machine: machine,
            p_item: items[4].id,
          }),
        ),
      );
      expect(results.filter((r) => !r.error)).toHaveLength(1);
      expect(results.filter((r) => r.error?.code === "23505")).toHaveLength(1);
      const events = await a
        .from("completion_events")
        .select("id")
        .eq("machine_id", machine)
        .eq("plan_item_id", items[4].id);
      expect(events.data).toHaveLength(1);
    });
    it("C/G: RLS and RPCs deny worker administration", async () => {
      expect(
        (
          await a
            .from("profiles")
            .update({ role: "ADMIN" })
            .eq("employee_number", "anything")
        ).error,
      ).not.toBeNull();
      expect(
        (
          await a.rpc("record_completion", {
            p_machine: machine,
            p_item: items[0].id,
            p_reopen: true,
            p_reason: "Neoprávněná oprava",
          })
        ).error?.code,
      ).toBe("42501");
    });
    it("D: supervisor correction retains history", async () => {
      expect(
        (
          await supervisor.rpc("record_completion", {
            p_machine: machine,
            p_item: items[0].id,
            p_reopen: true,
            p_reason: "Ověřená testovací oprava",
          })
        ).error,
      ).toBeNull();
      const history = await a
        .from("completion_events")
        .select("event_type")
        .eq("machine_id", machine)
        .eq("plan_item_id", items[0].id);
      expect(history.data?.map((e) => e.event_type).sort()).toEqual([
        "COMPLETE",
        "REOPEN",
      ]);
    });
  },
);
