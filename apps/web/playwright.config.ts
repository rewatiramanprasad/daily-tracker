import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: a real browser against the real web app and the real API.
 * Only login is faked (e2e/mock-supabase.ts) and the API uses a throwaway SQLite
 * database, so nothing here touches Supabase or production.
 */
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const API_PORT = Number(process.env.E2E_API_PORT ?? 8100);
const SUPABASE_PORT = Number(process.env.E2E_SUPABASE_PORT ?? 54399);
const JWT_SECRET = process.env.E2E_JWT_SECRET ?? "e2e-jwt-secret-not-for-production";
const CI = !!process.env.CI;

const ports = {
  E2E_WEB_PORT: String(WEB_PORT),
  E2E_API_PORT: String(API_PORT),
  E2E_SUPABASE_PORT: String(SUPABASE_PORT),
  E2E_JWT_SECRET: JWT_SECRET,
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Phone layout (tab bar, bottom sheets): only the tests tagged @mobile.
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: [
    {
      command: "node e2e/mock-supabase.ts",
      url: `http://localhost:${SUPABASE_PORT}/health`,
      env: ports,
      reuseExistingServer: !CI,
    },
    {
      command: "bash e2e/start-api.sh",
      url: `http://localhost:${API_PORT}/health`,
      env: ports,
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
    {
      // A production build in its own folder, so it never clashes with `pnpm dev`.
      command: `next build && next start --port ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}/login`,
      env: {
        NEXT_DIST_DIR: ".next-e2e",
        NEXT_PUBLIC_API_URL: `http://localhost:${API_PORT}`,
        NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${SUPABASE_PORT}`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key",
      },
      reuseExistingServer: !CI,
      timeout: 300_000,
    },
  ],
});
