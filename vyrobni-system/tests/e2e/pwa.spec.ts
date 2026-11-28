import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "allow" });
test("PWA exposes an installable manifest and a truthful offline fallback", async ({
  page,
  context,
  request,
}) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons).toHaveLength(3);
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Výrobní systém", exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Jste bez připojení" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Výrobní evidence vyžaduje internet. Žádné potvrzení nebylo uloženo offline.",
    ),
  ).toBeVisible();
});
