import { describe, expect, it } from "vitest";
import { appPayLink, appsFor, cleanUtr, detectPlatform, isValidUtr, upiLink, upiNote } from "./upi";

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
  it("offers BHIM only on Android", () => {
    expect(appsFor("ios").map((a) => a.id)).not.toContain("bhim");
    expect(appsFor("android").map((a) => a.id)).toContain("bhim");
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

  it("adds the reference to the end of the note, not as tr", () => {
    const link = upiLink({ ...pay, payRef: "CS-7A2F9C" });
    expect(new URL(link.replace("upi://", "https://x/")).searchParams.get("tn")).toBe("CricSplit Sky Hawks CS-7A2F9C");
    expect(link).not.toContain("tr=");
  });

  it("never cuts the reference off a long team name", () => {
    const n = upiNote("CricSplit The Very Long Corporate Cricket Club Name XI", "CS-7A2F9C");
    expect(n.length).toBeLessThanOrEqual(50);
    expect(n.endsWith(" CS-7A2F9C")).toBe(true);
  });

  it("leaves the note as it was without a reference", () => {
    expect(upiNote("CricSplit Sky Hawks")).toBe("CricSplit Sky Hawks");
    expect(upiNote("CricSplit Sky Hawks", null)).toBe("CricSplit Sky Hawks");
  });
});
