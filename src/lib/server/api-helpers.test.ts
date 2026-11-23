import { describe, expect, it } from "vitest";
import { bearerToken, field, fieldList, parseAppHeader } from "./api-helpers";

describe("bearerToken", () => {
  it("takes a JWT-shaped token", () => {
    expect(bearerToken("Bearer aaa.bbb.ccc")).toBe("aaa.bbb.ccc");
    expect(bearerToken("Bearer   a-b_c.d.e ")).toBe("a-b_c.d.e");
  });
  it("refuses anything else", () => {
    for (const h of [null, undefined, "", "Bearer", "Bearer abc", "Basic aaa.bbb.ccc", "aaa.bbb.ccc", "Bearer a.b.c.d", "Bearer a.b.c x"]) {
      expect(bearerToken(h)).toBeNull();
    }
  });
});

describe("parseAppHeader", () => {
  it("reads the version and platform", () => {
    expect(parseAppHeader("1.0.3 (android)")).toEqual({ version: "1.0.3", platform: "android" });
    expect(parseAppHeader(" 12.10.0 (iOS) ")).toEqual({ version: "12.10.0", platform: "ios" });
  });
  it("ignores anything it doesn't recognise", () => {
    for (const h of [null, "", "1.0 (android)", "1.0.0 (windows)", "1.0.0", "<script> (android)"]) expect(parseAppHeader(h)).toBeNull();
  });
});

describe("body fields", () => {
  it("trims strings and drops other types", () => {
    const body = { a: "  Rahul ", b: 5, list: ["bowler", 3, " batsman "] };
    expect(field(body, "a")).toBe("Rahul");
    expect(field(body, "b")).toBe("");
    expect(field(null, "a")).toBe("");
    expect(fieldList(body, "list")).toEqual(["bowler", "batsman"]);
    expect(fieldList(body, "a")).toEqual([]);
  });
});
