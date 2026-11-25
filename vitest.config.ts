import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests live next to the code in src/ and shared/ (shared with the mobile app). The browser tests in e2e/ run with Playwright.
export default defineConfig({
  test: { include: ["src/**/*.test.ts", "shared/**/*.test.ts"] },
  resolve: { alias: { "server-only": path.resolve(__dirname, "vitest.server-only.ts"), "@shared": path.resolve(__dirname, "shared"), "@": path.resolve(__dirname, "src") } },
});
