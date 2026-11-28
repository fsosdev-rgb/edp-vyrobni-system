import { NextResponse } from "next/server";
import { requireSession, fail } from "@/lib/api";
import { loadData } from "@/lib/data";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { db, me } = await requireSession();
    return NextResponse.json(await loadData(db, me), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    return fail(e);
  }
}
