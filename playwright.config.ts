import { defineConfig, devices } from "@playwright/test";

// Browser tests: the real app (built with test settings) against tests/e2e/fake-supabase.mjs on a scratch Postgres.
// Run: E2E_DATABASE_URL=postgres://… npm run test:e2e   (the database is wiped and re-seeded)
const SUPABASE_PORT = 54321;
const APP_PORT = Number(process.env.E2E_APP_PORT || 3200);
const env = {
  NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${SUPABASE_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon",
  SUPABASE_SERVICE_ROLE_KEY: "e2e-service",
  E2E_SERVICE_KEY: "e2e-service",
  NEXT_DIST_DIR: ".next-e2e",
  E2E_DATABASE_URL: process.env.E2E_DATABASE_URL || process.env.TEST_DATABASE_URL || "",
};

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.mjs",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: "off",
    locale: "fr-FR",
    timezoneId: "Africa/Algiers",
    ...devices["Pixel 7"],
  },
  webServer: [
    { command: "node tests/e2e/fake-supabase.mjs", port: SUPABASE_PORT, env, reuseExistingServer: false },
    {
      command: `npx next build && npx next start -p ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}/invite`,
      env,
      timeout: 300_000,
      reuseExistingServer: false,
    },
  ],
});
