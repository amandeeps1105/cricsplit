import { describe, expect, it } from "vitest";
import { codeScreenNumber, LOGIN_TEXT, sendCodeErrorText, SIGNUPS_PAUSED } from "./login";
import { welcomeError } from "./welcome";
import { toE164 } from "./phone";

const open = async () => true;
const closed = async () => false;

describe("login wording", () => {
  it("explains why a code wasn't sent", async () => {
    expect(await sendCodeErrorText({ status: 429 }, closed)).toBe(LOGIN_TEXT.tooMany);
    expect(await sendCodeErrorText({ status: 500, message: "Database error saving new user" }, closed)).toBe(SIGNUPS_PAUSED);
    expect(await sendCodeErrorText({ status: 500, message: "Database error saving new user" }, open)).toBe(LOGIN_TEXT.held);
    expect(await sendCodeErrorText({ status: 400, message: "Something odd" }, open)).toBe("Something odd");
    expect(await sendCodeErrorText({ status: 400 }, open)).toBe(LOGIN_TEXT.couldNotSend);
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
