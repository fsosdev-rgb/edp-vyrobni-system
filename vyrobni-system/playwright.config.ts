import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" },
    },
    {
      name: "iphone-webkit",
      use: { ...devices["iPhone 13"], launchOptions: {} },
    },
  ],
  webServer: {
    command:
      "node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only-not-a-real-key",
      SUPABASE_SERVICE_ROLE_KEY: "test-only-not-a-real-service-key",
      AUTH_MAPPING_SECRET:
        "test-only-mapping-secret-with-more-than-32-characters",
      APP_ORIGIN: "http://localhost:3000",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
