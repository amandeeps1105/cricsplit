import { describe, expect, it } from "vitest";
import { appPayLink, appsFor, cleanUtr, detectPlatform, isValidUtr, matchesCovered, PAY_OPTIONS, payNote, paymentMethodLabel, upiLink, upiNote } from "./upi";

describe("upiLink", () => {
  it("builds a UPI deep link with the amount in rupees", () => {
    const link = upiLink({ upiId: "vikram@okhdfc", payeeName: "Vikram Rao", amountPaise: 104500, note: "CricSplit Office XI" });
    expect(link).toBe("upi://pay?pa=vikram%40okhdfc&pn=Vikram%20Rao&am=1045.00&cu=INR&tn=CricSplit%20Office%20XI");
  });
});

describe("UTR", () => {
  it("cleans and validates", () => {
    expect(cleanUtr(" 4123 4567 8901 ")).toBe("412345678901");
    expect(isValidUtr("412345678901")).toBe(true);
    expect(isValidUtr("12")).toBe(false);
    expect(isValidUtr("AB1234567890")).toBe(false);
    expect(cleanUtr("UTR: 4123-4567-8901-99")).toBe("412345678901");
  });
});

describe("appPayLink", () => {
  const pay = { upiId: "vikram@okhdfc", payeeName: "Vikram Rao", amountPaise: 30000, note: "CricSplit Office XI" };
  const q = "pa=vikram%40okhdfc&pn=Vikram%20Rao&am=300.00&cu=INR&tn=CricSplit%20Office%20XI";
  it("opens one app on Android, falling back to our page", () => {
    expect(appPayLink("phonepe", "android", pay, "https://cricsplit.com/teams/x/pay#no-app")).toBe(
      `intent://pay?${q}#Intent;scheme=upi;package=com.phonepe.app;S.browser_fallback_url=https%3A%2F%2Fcricsplit.com%2Fteams%2Fx%2Fpay%23no-app;end`,
    );
  });
  it("uses each app's own link on iPhone", () => {
    expect(appPayLink("gpay", "ios", pay)).toBe(`gpay://upi/pay?${q}`);
    expect(appPayLink("phonepe", "ios", pay)).toBe(`phonepe://pay?${q}`);
    expect(appPayLink("paytm", "ios", pay)).toBe(`paytmmp://pay?${q}`);
    expect(appPayLink("cred", "ios", pay)).toBe(`credpay://upi/pay?${q}`);
  });
  it("falls back to the plain UPI link", () => {
    expect(appPayLink("bhim", "ios", pay)).toBe(`upi://pay?${q}`);
    expect(appPayLink("other_upi", "android", pay)).toBe(`upi://pay?${q}`);
  });
  it("offers the same four apps on Android and iPhone, no BHIM (27 Nov 2026)", () => {
    expect(appsFor("android").map((a) => a.id)).toEqual(["gpay", "phonepe", "paytm", "cred"]);
    expect(appsFor("ios").map((a) => a.id)).toEqual(["gpay", "phonepe", "paytm", "cred"]);
  });
  it("still names BHIM on old payments, but doesn't offer it as a choice", () => {
    expect(PAY_OPTIONS.map((o) => o.value)).not.toContain("bhim");
    expect(PAY_OPTIONS.map((o) => o.value)).toContain("other_upi");
    expect(paymentMethodLabel({ method: "upi", pay_app: "bhim" })).toBe("BHIM");
  });
  it("tells phones apart", () => {
    expect(detectPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 7)")).toBe("android");
    expect(detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe("other");
  });
});

describe("payment reference in the note", () => {
  const pay = { upiId: "rahul@okaxis", payeeName: "Rahul", amountPaise: 80000, note: "CricSplit Sky Hawks" };

  it("puts the reference first in the note, not as tr", () => {
    const link = upiLink({ ...pay, payRef: "CS-7A2F9C" });
    expect(new URL(link.replace("upi://", "https://x/")).searchParams.get("tn")).toBe("CS-7A2F9C CricSplit Sky Hawks");
    expect(link).not.toContain("tr=");
  });

  it("never cuts the reference off a long team name", () => {
    const n = upiNote("CricSplit The Very Long Corporate Cricket Club Name XI", "CS-7A2F9C");
    expect(n.length).toBeLessThanOrEqual(50);
    expect(n.startsWith("CS-7A2F9C ")).toBe(true);
  });

  it("doesn't add the reference twice", () => {
    expect(upiNote("CS-7A2F9C Sky Hawks v Royal Strikers 4 Nov", "CS-7A2F9C")).toBe("CS-7A2F9C Sky Hawks v Royal Strikers 4 Nov");
  });

  it("leaves the note as it was without a reference", () => {
    expect(upiNote("CricSplit Sky Hawks")).toBe("CricSplit Sky Hawks");
    expect(upiNote("CricSplit Sky Hawks", null)).toBe("CricSplit Sky Hawks");
  });
});

describe("the short payment note", () => {
  const open = [
    { opponent: "Royal Strikers", match_date: "2026-11-04", left_paise: 30000 },
    { opponent: "Old Boys", match_date: "2026-11-11", left_paise: 45000 },
    { opponent: "Dues FC", match_date: "2026-11-18", left_paise: 20000 },
  ];

  it("names the match a payment clears, oldest first", () => {
    expect(payNote({ payRef: "CS-DB559E", team: "Sky Hawks", matches: matchesCovered(open, 30000) }))
      .toBe("CS-DB559E Sky Hawks v Royal Strikers 4 Nov");
    // Part of the oldest match still names it.
    expect(matchesCovered(open, 15000).map((m) => m.opponent)).toEqual(["Royal Strikers"]);
  });

  it("counts the matches when a payment clears more than one", () => {
    expect(payNote({ payRef: "CS-DB559E", team: "Sky Hawks", matches: matchesCovered(open, 95000) }))
      .toBe("CS-DB559E Sky Hawks, 3 matches");
    expect(matchesCovered(open, 30001)).toHaveLength(2);
  });

  it("says CricSplit and the team when the payment isn't for a match", () => {
    expect(payNote({ payRef: "CS-DB559E", team: "Sky Hawks", matches: [] })).toBe("CS-DB559E CricSplit Sky Hawks");
    expect(payNote({ team: "Sky Hawks" })).toBe("CricSplit Sky Hawks");
  });

  it("stays within 50 characters, reference first, both names showing", () => {
    const n = payNote({ payRef: "CS-DB559E", team: "Mumbai Corporate Cricket Club Thunderbolts",
      matches: [{ opponent: "Long Named Opposition Cricket Club", match_date: "2026-12-25", left_paise: 100 }] });
    expect(n.length).toBeLessThanOrEqual(50);
    expect(n.startsWith("CS-DB559E Mumbai")).toBe(true);
    expect(n).toContain(" v Long");
    expect(n.endsWith(" 25 Dec")).toBe(true);
  });

  it("leaves out marks some UPI apps refuse", () => {
    expect(payNote({ team: "D'Souza XI & Co", matches: [{ opponent: "St. John's", match_date: "2026-01-02", left_paise: 1 }] }))
      .toBe("DSouza XI Co v St. Johns 2 Jan");
  });
});
