import { test, expect } from "@playwright/test";

test("local preview opens the main screen without authentication or production API requests", async ({
  page,
}) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      apiRequests.push(request.url());
  });
  await page.goto("/nahled");
  await expect(
    page.getByRole("heading", { name: "Výrobní automaty" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Ukázkový přehled s fiktivními daty/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Obnovit data" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Otevřít průvodku" }).first().click();
  await expect(
    page.getByRole("heading", { name: "AUTO-001", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Potvrdit hotovo" }).first(),
  ).toBeDisabled();
  await expect(
    page.getByRole("link", { name: "PDF", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Předání směny/ }).click();
  await expect(
    page.getByText(/Další směna pokračuje od listu 8/),
  ).toBeVisible();
  expect(apiRequests).toEqual([]);
});
