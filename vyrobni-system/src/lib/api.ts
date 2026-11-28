import "server-only";
import { NextResponse } from "next/server";
import { configured, sessionClient } from "./supabase/server";
import type { Profile } from "./types";
export class ApiError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function checkOrigin(request: Request) {
  const expected = process.env.APP_ORIGIN;
  if (!expected || request.headers.get("origin") !== new URL(expected).origin)
    throw new ApiError("Požadavek pochází z nepovoleného webu.", 403);
  if (!request.headers.get("content-type")?.includes("application/json"))
    throw new ApiError("Požadován JSON.", 415);
}
export async function jsonBody(request: Request) {
  const body = await request.text();
  if (body.length > 1_200_000)
    throw new ApiError("Požadavek je příliš velký.", 413);
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new ApiError("Neplatný JSON.");
  }
}
export async function requireSession() {
  if (!configured())
    throw new ApiError(
      "Supabase ještě není nakonfigurován. Postup najdete v README.",
      503,
    );
  const db = await sessionClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user) throw new ApiError("Přihlaste se prosím.", 401);
  const { data, error: profileError } = await db.rpc("current_actor");
  if (profileError || !data)
    throw new ApiError(
      "Účet není aktivní nebo relace vypršela. Přihlaste se znovu.",
      401,
    );
  return { db, me: data as Profile };
}
export function requireManager(me: Profile) {
  if (me.role === "WORKER") throw new ApiError("Nemáte oprávnění.", 403);
}
export function requireAdmin(me: Profile) {
  if (me.role !== "ADMIN") throw new ApiError("Nemáte oprávnění.", 403);
}
export function fail(error: unknown) {
  if (error instanceof ApiError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  const e = error as { code?: string; message?: string; name?: string };
  if (e.name === "ZodError")
    return NextResponse.json(
      { error: "Zkontrolujte vyplněné údaje." },
      { status: 400 },
    );
  const status =
    e.code === "42501"
      ? 403
      : e.code === "23505"
        ? 409
        : e.code?.startsWith("22") || e.code?.startsWith("23")
          ? 400
          : 500;
  const message =
    e.code === "23505"
      ? "Záznam již existuje nebo list již potvrdil jiný požadavek. Obnovte zobrazení."
      : status === 500
        ? "Požadavek se nepodařilo uložit. Obnovte data před dalším pokusem."
        : (e.message ?? "Neplatný požadavek.");
  // Never log passwords, session cookies or service keys.
  return NextResponse.json({ error: message }, { status });
}
