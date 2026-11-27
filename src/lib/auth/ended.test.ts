import { describe, expect, it } from "vitest";
import type { AuthError } from "@supabase/supabase-js";
import { loginCookies, loginEnded } from "./ended";

const err = (o: { code?: string; status?: number }) => o as unknown as AuthError;

describe("a login ended elsewhere", () => {
  it("is recognised from Supabase's answer", () => {
    expect(loginEnded(err({ code: "session_not_found", status: 403 }))).toBe(true);
    expect(loginEnded(err({ code: "user_not_found", status: 404 }))).toBe(true);
    expect(loginEnded(err({ status: 401 }))).toBe(true);
  });
  it("network trouble or no error never logs anyone out", () => {
    expect(loginEnded(null)).toBe(false);
    expect(loginEnded(err({ code: "unexpected_failure", status: 500 }))).toBe(false);
    expect(loginEnded(err({ status: 0 }))).toBe(false);
  });
});

describe("clearing an ended login (no more redirect loops)", () => {
  it("finds the Supabase login cookies, split or whole, and the login check, nothing else", () => {
    const header = "sb-abcd-auth-token.0=x; sb-abcd-auth-token.1=y; cs-sid=z; cs-theme=dark; sb-abcd-auth-token=w; other=1; cs-in=1";
    expect(loginCookies(header)).toEqual(["sb-abcd-auth-token.0", "sb-abcd-auth-token.1", "cs-sid", "sb-abcd-auth-token", "cs-in"]);
    expect(loginCookies(null)).toEqual([]);
  });
});
