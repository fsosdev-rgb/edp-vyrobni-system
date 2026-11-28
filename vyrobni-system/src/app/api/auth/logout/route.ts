import { NextResponse } from "next/server";
import { checkOrigin, fail } from "@/lib/api";
import { sessionClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const db = await sessionClient();
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
