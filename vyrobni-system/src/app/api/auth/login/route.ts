import { NextResponse } from "next/server";
import { loginSchema } from "@/lib/validation";
import { ApiError, checkOrigin, fail, jsonBody } from "@/lib/api";
import {
  configured,
  serviceClient,
  sessionClient,
} from "@/lib/supabase/server";
import { employeeEmail, loginKey } from "@/lib/auth-identity";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    if (!configured())
      throw new ApiError("Připojení Supabase ještě není nastavené.", 503);
    const input = loginSchema.parse(await jsonBody(request));
    const service = serviceClient();
    for (const [key, max] of [
      [loginKey(input.employee, process.env.AUTH_MAPPING_SECRET!), 10],
      ["global", 100],
    ] as const) {
      const { data, error } = await service.rpc("consume_login_attempt", {
        p_key: key,
        p_max: max,
      });
      if (error) throw new ApiError("Přihlášení je dočasně nedostupné.", 503);
      if (!data)
        throw new ApiError("Příliš mnoho pokusů. Zkuste to za 15 minut.", 429);
    }
    const db = await sessionClient();
    const { error } = await db.auth.signInWithPassword({
      email: employeeEmail(input.employee, process.env.AUTH_MAPPING_SECRET!),
      password: input.password,
    });
    if (error)
      throw new ApiError(
        "Nesprávné přihlašovací údaje nebo neaktivní účet.",
        401,
      );
    const { error: profileError } = await db.rpc("current_actor");
    if (profileError) {
      await db.auth.signOut();
      throw new ApiError(
        "Nesprávné přihlašovací údaje nebo neaktivní účet.",
        401,
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
