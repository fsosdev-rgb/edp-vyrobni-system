import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  dateTime,
  machineItems,
  machineLabels,
  type Data,
  type Machine,
} from "./types";
import { exportCsv } from "./csv";
export function historyRows(data: Data, m: Machine): string[][] {
  const template = data.templates.find((t) => t.id === m.template_id)!;
  return [
    [
      "Automat",
      "Model",
      "Šablona",
      "Verze",
      "DEMO",
      "Pozice",
      "Sekce",
      "Výkres",
      "List",
      "Událost",
      "Osobní číslo",
      "Autor",
      "Čas UTC",
      "Čas Europe/Prague",
      "Směna",
      "Důvod opravy",
    ],
    ...data.events
      .filter((e) => e.machine_id === m.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((e) => {
        const item = data.items.find((i) => i.id === e.plan_item_id)!,
          section = data.sections.find((s) => s.id === item.section_id)!,
          position = data.positions.find((p) => p.id === section.position_id)!,
          actor = data.profiles.find((p) => p.id === e.actor_user_id)!;
        return [
          m.machine_number,
          m.model,
          template.name,
          String(template.version),
          template.is_demo ? "ANO" : "NE",
          `${position.position_number} - ${position.name}`,
          section.name,
          section.drawing_number,
          item.sheet_number,
          e.event_type === "COMPLETE" ? "Potvrzení" : "Oprava",
          actor.employee_number,
          actor.display_name,
          e.created_at,
          dateTime(e.created_at),
          e.shift ?? "",
          e.reason ?? "",
        ];
      }),
  ];
}
export function machineCsv(data: Data, m: Machine) {
  const rows = historyRows(data, m);
  if (rows.length === 1) {
    const template = data.templates.find((t) => t.id === m.template_id)!;
    rows.push([
      m.machine_number,
      m.model,
      template.name,
      String(template.version),
      template.is_demo ? "ANO" : "NE",
      "",
      "",
      "",
      "",
      "Dosud bez událostí",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
  }
  return exportCsv(rows);
}
export async function machinePdf(data: Data, m: Machine) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Výrobní průvodka ${m.machine_number}`);
  pdf.setAuthor("Výrobní systém");
  const font = await pdf.embedFont(
    await readFile(
      path.join(process.cwd(), "public/fonts/NotoSans-Regular.ttf"),
    ),
    { subset: true },
  );
  const template = data.templates.find((t) => t.id === m.template_id)!;
  const navy = rgb(0.075, 0.18, 0.32),
    gray = rgb(0.38, 0.45, 0.54);
  let page: PDFPage;
  let y = 0;
  const newPage = () => {
    page = pdf.addPage([595.28, 841.89]);
    y = 768;
    page.drawText("VÝROBNÍ SYSTÉM  /  ELEKTRONICKÁ PRŮVODKA", {
      x: 42,
      y: 808,
      size: 9,
      font,
      color: gray,
    });
    page.drawLine({
      start: { x: 42, y: 795 },
      end: { x: 553, y: 795 },
      color: rgb(0.85, 0.89, 0.93),
      thickness: 1,
    });
  };
  const line = (text: string, size = 10, color = navy) => {
    for (const part of wrap(text, font, size, 510)) {
      if (y < 62) newPage();
      page.drawText(part, { x: 42, y, size, font, color });
      y -= size * 1.55;
    }
  };
  const heading = (text: string) => {
    if (y < 160) newPage();
    y -= 14;
    line(text, 14);
    y -= 7;
  };
  newPage();
  line(`Výrobní průvodka ${m.machine_number}`, 20);
  y -= 8;
  line(`Model: ${m.model || "neuveden"} | Stav: ${machineLabels[m.status]}`);
  line(`Plán: ${template.name} | Verze: ${template.version}`);
  line(
    template.is_demo
      ? "DEMONSTRAČNÍ DATA - neověřený výrobní plán"
      : "Výrobní záznam",
  );
  line(
    `Export: ${dateTime(new Date().toISOString())} (Europe/Prague)`,
    9,
    gray,
  );
  heading("Aktuální stav výrobních listů");
  for (const p of data.positions
    .filter((p) => p.template_id === m.template_id)
    .sort((a, b) => a.sort_order - b.sort_order)) {
    heading(`Pozice ${p.position_number} - ${p.name}`);
    for (const s of data.sections
      .filter((s) => s.position_id === p.id)
      .sort((a, b) => a.sort_order - b.sort_order)) {
      if (y < 105) newPage();
      y -= 8;
      line(`${s.name}${s.drawing_number ? " | " + s.drawing_number : ""}`, 11);
      for (const i of machineItems(data, m, p.id).filter(
        (i) => i.section_id === s.id,
      )) {
        const state = data.states.find(
            (st) => st.machine_id === m.id && st.plan_item_id === i.id,
          ),
          actor = data.profiles.find((a) => a.id === state?.completed_by);
        line(
          `List ${i.sheet_number}${i.is_required ? "" : " (volitelný)"}: ${state?.status === "DONE" ? `HOTOVO | ${actor?.display_name} (${actor?.employee_number}) | ${dateTime(state.completed_at)}` : "Čeká na dokončení"}`,
          9,
        );
      }
    }
  }
  heading("Úplná historie potvrzení a oprav");
  const rows = historyRows(data, m).slice(1);
  if (!rows.length) line("Dosud bez potvrzení.");
  rows.forEach((r) => {
    line(`${r[9]} | Pozice ${r[5]} | ${r[6]} | List ${r[8]}`, 10);
    line(
      `${r[11]} (${r[10]}) | ${r[13]} | Směna: ${r[14] || "neuvedena"}`,
      9,
      gray,
    );
    if (r[15]) line(`Důvod: ${r[15]}`, 9);
    y -= 8;
  });
  heading("Předání směn");
  const notes = data.notes.filter((n) => n.machine_id === m.id);
  if (!notes.length) line("Bez poznámek.");
  notes.forEach((n) => {
    const p = data.profiles.find((p) => p.id === n.author_user_id);
    line(
      `${dateTime(n.created_at)} | ${p?.display_name} (${p?.employee_number})`,
      9,
      gray,
    );
    line(n.content);
    y -= 8;
  });
  heading("Výrobní závady");
  const issues = data.issues.filter((i) => i.machine_id === m.id);
  if (!issues.length) line("Bez nahlášených závad.");
  issues.forEach((i) => {
    line(
      `${i.status === "RESOLVED" ? "Vyřešena" : i.status === "NEW" ? "Nová" : "V řešení"} | ${dateTime(i.created_at)}`,
      10,
    );
    line(i.description);
    if (i.cause) line(`Příčina: ${i.cause}`);
    if (i.resolution) line(`Náprava: ${i.resolution}`);
    y -= 8;
  });
  line(
    "Potvrzení operace samo o sobě neurčuje příčinu ani odpovědnost za závadu.",
    9,
    gray,
  );
  pdf.getPages().forEach((p, index) => {
    p.drawText(
      `${m.machine_number} | v${template.version} | ${index + 1} / ${pdf.getPageCount()}`,
      { x: 42, y: 31, size: 9, font, color: gray },
    );
  });
  return pdf.save();
}
function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const paragraph of text
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .split("\n")) {
    let current = "";
    for (const char of paragraph) {
      if (font.widthOfTextAtSize(current + char, size) > width) {
        const space = current.lastIndexOf(" ");
        if (space > current.length * 0.5) {
          lines.push(current.slice(0, space));
          current = current.slice(space + 1) + char;
        } else {
          lines.push(current);
          current = char;
        }
      } else current += char;
    }
    lines.push(current || " ");
  }
  return lines;
}
