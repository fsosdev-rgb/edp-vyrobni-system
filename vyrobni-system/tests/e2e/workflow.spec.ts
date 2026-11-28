import { test, expect, type Page } from "@playwright/test";
import { fixture } from "../fixture";
import type { Data } from "../../src/lib/types";
async function mock(page: Page, data: Data) {
  await page.route("**/api/data", (r) => r.fulfill({ json: data }));
}
test("mobile and desktop: navigate, search, filter, and inspect a position", async ({
  page,
}, info) => {
  const data = fixture();
  await mock(page, data);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Výrobní automaty" }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/${info.project.name}-machines.png`,
    fullPage: true,
  });
  await page
    .getByRole("textbox", { name: "Vyhledat automat" })
    .fill("AUTO-002");
  await expect(
    page.getByRole("heading", { name: "AUTO-001", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "AUTO-002", exact: true }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Vyhledat automat" }).fill("");
  await page.getByRole("button", { name: "Otevřít průvodku" }).first().click();
  await page.getByRole("button", { name: /Pozice 1/ }).click();
  await expect(
    page.getByRole("heading", { name: "Předmontáž soklu · DEMO", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sheet-row").first()).toContainText(
    "Demo pracovník A",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `test-results/${info.project.name}-position.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("F: rejected network mutation never displays an unsaved completion", async ({
  page,
}) => {
  const data = fixture();
  await mock(page, data);
  await page.route("**/api/actions", (r) => r.abort("failed"));
  await page.goto("/");
  await page.getByRole("button", { name: "Otevřít průvodku" }).first().click();
  await page.getByRole("button", { name: /Pozice 1/ }).click();
  const row = page.locator(".sheet-row").filter({ hasText: "List 8" });
  await row.getByRole("button", { name: "Potvrdit hotovo" }).click();
  await expect(page.locator(".notice[role=alert]")).toContainText(
    "Výsledek zápisu není známý",
  );
  await expect(
    row.getByRole("button", { name: "Potvrdit hotovo" }),
  ).toBeVisible();
  await expect(row.getByText("Dokončeno", { exact: true })).toHaveCount(0);
});
test("successful confirmation appears only after server acceptance and reload", async ({
  page,
}) => {
  const data = fixture();
  await mock(page, data);
  await page.route("**/api/actions", async (route) => {
    const a = route.request().postDataJSON();
    await new Promise((r) => setTimeout(r, 200));
    data.states.push({
      id: crypto.randomUUID(),
      machine_id: a.machine,
      plan_item_id: a.item,
      status: "DONE",
      completed_by: data.me.id,
      completed_at: "2026-11-19T16:00:00Z",
    });
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Otevřít průvodku" }).first().click();
  const row = page.locator(".sheet-row").filter({ hasText: "List 8" }).first();
  await row.getByRole("button", { name: "Potvrdit hotovo" }).click();
  await expect(row.getByText("Dokončeno", { exact: true })).toBeVisible();
  await expect(row).toContainText("Demo administrátor");
});
test("server conflict remains visible and does not impersonate another worker", async ({
  page,
}) => {
  const data = fixture();
  await mock(page, data);
  await page.route("**/api/actions", (r) =>
    r.fulfill({
      status: 409,
      json: { error: "List již potvrdil jiný požadavek. Obnovte zobrazení." },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Otevřít průvodku" }).first().click();
  await page.getByRole("button", { name: "Potvrdit hotovo" }).first().click();
  await expect(page.locator(".notice[role=alert]")).toContainText(
    "jiný požadavek",
  );
  await expect(page.getByText("List je potvrzen a uložen.")).toHaveCount(0);
});
test("worker cannot see administration; production history and handover remain accessible", async ({
  page,
}) => {
  const data = fixture();
  data.me = data.profiles[1];
  await mock(page, data);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Nový automat" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Zaměstnanci", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Otevřít průvodku" }).first().click();
  await expect(page.getByRole("button", { name: /Opravit list/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: /Předání směny/ }).click();
  await expect(
    page.getByText(/Další směna pokračuje od listu 8/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Historie", exact: true }).click();
  await expect(page.getByRole("table")).toContainText("1024");
  await expect(page.getByRole("table")).toContainText("1057");
});
test("CSV preview validates rows before applying and saving a draft", async ({
  page,
}) => {
  const data = fixture();
  await mock(page, data);
  await page.goto("/");
  const mobile = page.getByRole("button", { name: "Otevřít menu" });
  if (await mobile.isVisible()) await mobile.click();
  await page
    .getByRole("button", { name: "Výrobní šablony", exact: true })
    .click();
  await page.getByRole("button", { name: "Nová šablona", exact: true }).click();
  await page
    .getByLabel("Název šablony", { exact: true })
    .fill("Testovací plán");
  const csv =
    "Pozice;Název pozice;Sekce;Název sekce;Číslo výkresu nebo sestavy;Číslo listu;Pořadí\n1;DEMO;A;DEMO sekce;DEMO-1;003-A;1";
  await page.locator("input[type=file]").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByRole("dialog")).toContainText("003-A");
  await page
    .getByRole("button", { name: "Použít zkontrolované řádky" })
    .click();
  await expect(
    page.getByRole("textbox", { name: "sheet řádek 1", exact: true }),
  ).toHaveValue("003-A");
});
test("API refuses cross-origin writes before evaluating authentication", async ({
  request,
}) => {
  const response = await request.post("/api/actions", {
    headers: {
      Origin: "https://attacker.invalid",
      "Content-Type": "application/json",
    },
    data: { action: "machine" },
  });
  expect(response.status()).toBe(403);
});
