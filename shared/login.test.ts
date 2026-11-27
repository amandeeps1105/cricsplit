import { describe, expect, it } from "vitest";
import { codeRequest, codeScreenNumber, LOGIN_TEXT, sendCodeErrorText, SIGNUPS_PAUSED } from "./login";
import { welcomeError } from "./welcome";
import { isJunkMobile, toE164 } from "./phone";

const open = async () => true;
const closed = async () => false;

describe("login wording", () => {
  it("explains why a code wasn't sent", async () => {
    expect(await sendCodeErrorText({ status: 429 }, closed)).toBe(LOGIN_TEXT.tooMany);
    expect(await sendCodeErrorText({ status: 403, message: LOGIN_TEXT.banned }, closed)).toBe(LOGIN_TEXT.banned);
    expect(await sendCodeErrorText({ status: 500, message: "Database error saving new user" }, closed)).toBe(SIGNUPS_PAUSED);
    expect(await sendCodeErrorText({ status: 500, message: "Database error saving new user" }, open)).toBe(LOGIN_TEXT.held);
    expect(await sendCodeErrorText({ status: 400, message: "Something odd" }, open)).toBe("Something odd");
    expect(await sendCodeErrorText({ status: 400 }, open)).toBe(LOGIN_TEXT.couldNotSend);
    expect(await sendCodeErrorText({ status: 400, message: "captcha protection: request disallowed (timeout-or-duplicate)" }, closed)).toBe(LOGIN_TEXT.botCheck);
  });
  it("adds the bot check's answer only when there is one", () => {
    expect(codeRequest("+919876543210", undefined)).toEqual({ phone: "+919876543210" });
    expect(codeRequest("+919876543210", "tok")).toEqual({ phone: "+919876543210", options: { captchaToken: "tok" } });
    expect(codeRequest("+919876543210", "")).toEqual({ phone: "+919876543210", options: { captchaToken: "" } });
  });
  it("shows the number on the code screen", () => {
    expect(codeScreenNumber(toE164("98765 43210")!)).toBe("+91 9876543210");
  });
});

describe("welcome checks", () => {
  it("matches the website's messages", () => {
    expect(welcomeError({ name: " ", upi: "", consent: true })).toBe("Enter your name (up to 80 characters).");
    expect(welcomeError({ name: "Asha", upi: "asha", consent: true })).toBe("That UPI ID doesn't look right. It should look like name@okaxis.");
    expect(welcomeError({ name: "Asha", upi: "", consent: false })).toBe("Please tick the box to continue.");
    expect(welcomeError({ name: "Asha", upi: "asha@okaxis", consent: true })).toBeNull();
  });
});

describe("isJunkMobile", () => {
  it("spots made-up numbers like the database does", () => {
    for (const n of ["+919999999999", "+919000000000", "+919876543210", "+916789012345"]) expect(isJunkMobile(n)).toBe(true);
    for (const n of ["+919871234560", "+919000000001", "+916012345678"]) expect(isJunkMobile(n)).toBe(false);
  });
});
