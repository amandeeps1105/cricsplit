import { describe, expect, it } from "vitest";
import { compareVersions, updateRequired } from "./version";

describe("versions", () => {
  it("compares as numbers", () => {
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
    expect(compareVersions("1.2.0", "1.2.0")).toBe(0);
    expect(compareVersions("0.9.0", "1.0.0")).toBe(-1);
  });
  it("asks old or broken apps to update, matching the database's app_update_required", () => {
    expect(updateRequired("1.1.9", "1.2.0")).toBe(true);
    expect(updateRequired("1.2.0", "1.2.0")).toBe(false);
    expect(updateRequired("1.10.0", "1.2.0")).toBe(false);
    expect(updateRequired("1.0.0", null)).toBe(false);
    expect(updateRequired("dev", "0.0.0")).toBe(true);
  });
});
