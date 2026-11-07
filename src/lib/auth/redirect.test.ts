import { describe, expect, it } from "vitest";
import { safeNext } from "./redirect";
import { toE164 } from "../phone";

describe("safeNext", () => {
  it("allows our own pages", () => {
    expect(safeNext("/dashboard")).toBe("/dashboard");
    expect(safeNext("/teams/abc?tab=dues")).toBe("/teams/abc?tab=dues");
  });
  it("blocks other sites and loops", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "evil.com", "/login", "/auth/callback", "", null, undefined]) {
      expect(safeNext(bad)).toBe("/dashboard");
    }
  });
});

describe("toE164", () => {
  it("normalises Indian numbers", () => {
    for (const input of ["9876543210", "98765 43210", "09876543210", "+91 98765-43210", "+919876543210"]) {
      expect(toE164(input)).toBe("+919876543210");
    }
  });
  it("keeps other countries when typed with +", () => {
    expect(toE164("+44 7700 900123")).toBe("+447700900123");
  });
  it("rejects nonsense", () => {
    expect(toE164("12345")).toBeNull();
    expect(toE164("abc")).toBeNull();
  });
});
