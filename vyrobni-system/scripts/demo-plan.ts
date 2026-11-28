import type { PlanRow } from "../src/lib/validation";
// Intentionally fictional identifiers. NOT a transcription of unverified engineering drawings.
export const demoRows: PlanRow[] = [
  {
    position: "1",
    position_name: "Sokl · DEMO",
    section: "A",
    section_name: "Předmontáž soklu · DEMO",
    sheets: ["3", "4", "5", "6", "7", "8"],
  },
  {
    position: "1",
    position_name: "Sokl · DEMO",
    section: "B",
    section_name: "Osvětlení soklu · DEMO",
    sheets: ["2"],
  },
  {
    position: "1",
    position_name: "Sokl · DEMO",
    section: "C",
    section_name: "Hlavní montáž · DEMO",
    sheets: ["4", "5"],
  },
  {
    position: "2",
    position_name: "Boční celky · DEMO",
    section: "A",
    section_name: "Boční osvětlení · DEMO",
    sheets: ["2", "3"],
  },
  {
    position: "2",
    position_name: "Boční celky · DEMO",
    section: "B",
    section_name: "Hlavní montáž · DEMO",
    sheets: ["7", "8", "9"],
  },
  {
    position: "3",
    position_name: "Dveře a příbal · DEMO",
    section: "A",
    section_name: "Montáž dveří · DEMO",
    sheets: ["2", "3"],
  },
  {
    position: "3",
    position_name: "Dveře a příbal · DEMO",
    section: "B",
    section_name: "Příbal · DEMO",
    sheets: ["1"],
  },
  {
    position: "4",
    position_name: "Dokončení · DEMO",
    section: "A",
    section_name: "Pult · DEMO",
    sheets: ["3", "4", "5"],
  },
  {
    position: "4",
    position_name: "Dokončení · DEMO",
    section: "B",
    section_name: "Hlavní montáž · DEMO",
    sheets: ["25", "26", "27"],
  },
].flatMap((group, gi) =>
  group.sheets.map((sheet, si) => ({
    position: group.position,
    position_name: group.position_name,
    section: group.section,
    section_name: group.section_name,
    drawing: `DEMO-P${group.position}-${group.section}`,
    sheet,
    order: gi * 100 + si,
    name: "",
    required: true,
  })),
);
