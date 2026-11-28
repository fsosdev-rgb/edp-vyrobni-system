import { it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { mkdir, writeFile } from "node:fs/promises";
import { fixture } from "./fixture";
import { machinePdf, machineCsv } from "../src/lib/export";
it("exports a Czech PDF with a complete multi-page history and CSV", async () => {
  const data = fixture(),
    machine = data.machines[0];
  data.events.push({
    ...data.events[0],
    id: crypto.randomUUID(),
    event_type: "REOPEN",
    previous_status: "DONE",
    new_status: "PENDING",
    reason:
      "Oprava nesprávného potvrzení. Příliš žluťoučký kůň úpěl ďábelské ódy. ".repeat(
        15,
      ),
  });
  const pdf = await machinePdf(data, machine);
  expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(2);
  expect(machineCsv(data, machine)).toContain("Oprava");
  await mkdir("output/pdf", { recursive: true });
  await writeFile("output/pdf/demo-pruvodka.pdf", pdf);
});

it("includes machine and plan version in CSV even before the first operation", () => {
  const data = fixture();
  const csv = machineCsv(data, data.machines[1]);
  expect(csv).toContain("AUTO-002");
  expect(csv).toContain("Demonstrační montážní plán");
  expect(csv).toContain('"1"');
  expect(csv).toContain("Dosud bez událostí");
});
