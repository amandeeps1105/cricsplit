import { describe, expect, it, vi } from "vitest";
import { codeTarget, phoneChangeRefusal } from "./phone-change-guard";

const login = { user: { id: "u1", phone: "919800000001" }, sms: { otp: "123456", sms_type: "sms" } };
const change = { user: { id: "u1", phone: "919800000001", new_phone: "919800000002" }, sms: { otp: "123456", sms_type: "phone_change" } };
const firstNumber = { user: { id: "u1", phone: "", new_phone: "919800000002" }, sms: { otp: "123456", sms_type: "phone_change" } };

describe("WhatsApp code sender: number changes", () => {
  it("knows a login code from a number change, and where each goes", () => {
    expect(codeTarget(login)).toEqual({ phone: "919800000001", change: false });
    expect(codeTarget(change)).toEqual({ phone: "919800000002", change: true });
    // A Google account adding its first number isn't a change.
    expect(codeTarget(firstNumber)).toEqual({ phone: "919800000002", change: false });
    // A login while a change is pending still goes to the login number.
    expect(codeTarget({ ...login, user: { ...login.user, new_phone: "919800000002" } })).toEqual({ phone: "919800000001", change: false });
    // Older Supabase without sms_type: new_phone means a change.
    expect(codeTarget({ user: change.user, sms: { otp: "1" } })).toEqual({ phone: "919800000002", change: true });
  });

  it("sends logins and first numbers without asking", async () => {
    const allowed = vi.fn();
    expect(await phoneChangeRefusal(login, allowed)).toBeNull();
    expect(await phoneChangeRefusal(firstNumber, allowed)).toBeNull();
    expect(allowed).not.toHaveBeenCalled();
  });

  it("a change needs the tapped link; it fails closed when it can't check", async () => {
    const yes = vi.fn(async () => true);
    expect(await phoneChangeRefusal(change, yes)).toBeNull();
    expect(yes).toHaveBeenCalledWith("u1", "919800000002");
    expect(await phoneChangeRefusal(change, async () => false)).toMatch(/Tap the link we emailed you/);
    expect(await phoneChangeRefusal(change, null)).toMatch(/isn't available/);
    expect(await phoneChangeRefusal(change, async () => { throw new Error("down"); })).toMatch(/isn't available/);
    expect(await phoneChangeRefusal({ ...change, user: { ...change.user, id: undefined } }, yes)).toMatch(/isn't available/);
  });
});
