import { z } from "zod";
import { ApiError, fail, requireManager, requireSession } from "@/lib/api";
import { loadData } from "@/lib/data";
import { machineCsv, machinePdf } from "@/lib/export";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { db, me } = await requireSession();
    requireManager(me);
    const { id } = await params;
    z.uuid().parse(id);
    const data = await loadData(db, me);
    const m = data.machines.find((m) => m.id === id);
    if (!m) throw new ApiError("Automat neexistuje.", 404);
    const format = new URL(request.url).searchParams.get("format");
    if (!["csv", "pdf"].includes(format ?? ""))
      throw new ApiError("Neplatný formát exportu.");
    const name = m.machine_number.replace(/[^a-zA-Z0-9_-]/g, "_");
    const body =
      format === "pdf"
        ? Buffer.from(await machinePdf(data, m))
        : machineCsv(data, m);
    return new Response(body, {
      headers: {
        "Content-Type":
          format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}.${format}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return fail(e);
  }
}
