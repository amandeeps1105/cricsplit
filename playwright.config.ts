import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: real browser, phone-sized, against the local copy started by
 * `bash e2e/stack/up.sh`. E2E_SLOW=1 adds a slow mobile connection.
 * Tests run one at a time because they share one database.
 */
export default defineConfig({
  testDir: "e2e/tests",
  fullyParallel: false,
  workers: 1,
  retries: 0, // a flaky test is a bug we want to see
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    ...devices["Pixel 7"],
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
    // The offline helper would sit between the tests and the app; tests talk to the app directly.
    serviceWorkers: "block",
    screenshot: "only-on-failure",
  },
});
