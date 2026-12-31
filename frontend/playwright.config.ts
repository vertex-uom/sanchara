import { defineConfig, devices } from "@playwright/test";

// Runs against an already running dev server; in Docker that is the web
// container (`docker compose run --rm e2e`, see docker-compose.yml).
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  // The dev server is slow when many pages load at once: run two tests at a time
  // and wait longer than Playwright's usual 5 seconds.
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
