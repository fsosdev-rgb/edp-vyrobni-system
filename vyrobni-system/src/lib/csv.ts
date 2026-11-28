import Papa from "papaparse";
import { rowSchema, type PlanRow } from "./validation";
export const headers = [
  "Pozice",
  "Název pozice",
  "Sekce",
  "Název sekce",
  "Číslo výkresu nebo sestavy",
  "Číslo listu",
  "Pořadí",
  "Povinný",
];
export function validateRows(rows: PlanRow[]) {
  const seen = new Set<string>(),
    positions = new Map<string, string>(),
    sections = new Map<string, string>();
  if (!rows.length || rows.length > 2000)
    throw new Error("Šablona musí obsahovat 1–2000 listů.");
  rows.forEach((r, index) => {
    rowSchema.parse(r);
    const pk = r.position,
      sk = JSON.stringify([pk, r.section]),
      key = JSON.stringify([pk, r.section, r.sheet]);
    if (seen.has(key))
      throw new Error(`Řádek ${index + 2}: duplicitní list v sekci.`);
    if (positions.has(pk) && positions.get(pk) !== r.position_name)
      throw new Error(`Řádek ${index + 2}: neshodný název pozice.`);
    const signature = JSON.stringify([r.section_name, r.drawing]);
    if (sections.has(sk) && sections.get(sk) !== signature)
      throw new Error(`Řádek ${index + 2}: neshodný název nebo výkres sekce.`);
    seen.add(key);
    positions.set(pk, r.position_name);
    sections.set(sk, signature);
  });
  return rows;
}
export function parsePlanCsv(csv: string): PlanRow[] {
  if (csv.length > 1000000) throw new Error("CSV může mít nejvýše 1 MB.");
  const result = Papa.parse<Record<string, string>>(
    csv.replace(/^\uFEFF/, ""),
    { header: true, skipEmptyLines: "greedy" },
  );
  if (result.errors.length) throw new Error(`CSV: ${result.errors[0].message}`);
  if (!headers.slice(0, 7).every((h) => result.meta.fields?.includes(h)))
    throw new Error("CSV nemá požadované české sloupce. Stáhněte vzor.");
  const rows = result.data.map((r, index) => {
    const order = r["Pořadí"]?.trim();
    if (!/^\d{1,6}$/.test(order ?? ""))
      throw new Error(`Řádek ${index + 2}: neplatné pořadí.`);
    const required = r["Povinný"]?.trim() || "ano";
    if (!["ano", "ne"].includes(required))
      throw new Error(`Řádek ${index + 2}: Povinný musí být ano nebo ne.`);
    const parsed = rowSchema.safeParse({
      position: r.Pozice,
      position_name: r["Název pozice"],
      section: r.Sekce,
      section_name: r["Název sekce"],
      drawing: r["Číslo výkresu nebo sestavy"] ?? "",
      sheet: r["Číslo listu"],
      order: Number(order),
      required: required === "ano",
      name: "",
    });
    if (!parsed.success)
      throw new Error(`Řádek ${index + 2}: ${parsed.error.issues[0].message}`);
    return parsed.data;
  });
  return validateRows(rows);
}
export function planCsv(rows: PlanRow[]) {
  return Papa.unparse(
    {
      fields: headers,
      data: rows.map((r) => [
        r.position,
        r.position_name,
        r.section,
        r.section_name,
        r.drawing,
        r.sheet,
        String(r.order),
        r.required ? "ano" : "ne",
      ]),
    },
    { delimiter: ";", escapeFormulae: true },
  );
}
// Prefix dangerous spreadsheet expressions, including whitespace-prefixed formulas.
export function csvCell(value: unknown) {
  const s = String(value ?? "");
  return /^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
export function exportCsv(rows: unknown[][]) {
  return (
    "\uFEFF" +
    Papa.unparse(
      rows.map((r) => r.map(csvCell)),
      { delimiter: ";", quotes: true },
    )
  );
}
