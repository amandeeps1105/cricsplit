import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Safari froze for 5 to 17 seconds on a long list of tickets because of it (30 Dec 2026). Shadows are box-shadows.
it("no drop-shadow filter in the website's styles", () => {
  const css = readFileSync("src/app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  expect(css).not.toMatch(/filter:[^;]*drop-shadow\(/);
});
