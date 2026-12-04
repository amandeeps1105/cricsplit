import { describe, expect, it } from "vitest";
import { androidHandOff, handOffAllowed, inAppBrowser } from "./in-app";

const ANDROID_WA = "Mozilla/5.0 (Linux; Android 14; SM-A146U; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 WhatsApp/2.24.25";
const IOS_WA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/24.25";
const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const APP_WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36";

describe("in-app browsers", () => {
  it("spots any Android app's built-in browser, even when it doesn't name itself (WhatsApp, 4 Dec)", () => {
    expect(inAppBrowser(APP_WEBVIEW)).toEqual({ app: "another app", os: "android" });
    const samsung = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36";
    expect(inAppBrowser(samsung)).toBeNull();
  });

  it("spots WhatsApp on Android and iPhone", () => {
    expect(inAppBrowser(ANDROID_WA)).toEqual({ app: "WhatsApp", os: "android" });
    expect(inAppBrowser(IOS_WA)).toEqual({ app: "WhatsApp", os: "ios" });
    expect(inAppBrowser(`${CHROME} [FB_IAB/FB4A;FBAV/453.0]`)).toEqual({ app: "Facebook", os: "android" });
  });

  it("leaves normal browsers and our own app's check page alone", () => {
    expect(inAppBrowser(CHROME)).toBeNull();
    expect(inAppBrowser(SAFARI)).toBeNull();
    expect(handOffAllowed("/bot-check?x=1")).toBe(false);
    expect(handOffAllowed("/bot-check")).toBe(false);
    expect(handOffAllowed("/teams/abc/pay")).toBe(true);
  });

  it("hands the same page to the phone, with the page itself as the fallback", () => {
    const link = androidHandOff("https://beta.cricsplit.com/teams/abc/pay?x=1");
    expect(link).toBe("intent://beta.cricsplit.com/teams/abc/pay?x=1#Intent;scheme=https;action=android.intent.action.VIEW;"
      + "S.browser_fallback_url=https%3A%2F%2Fbeta.cricsplit.com%2Fteams%2Fabc%2Fpay%3Fx%3D1;end");
    expect(link).not.toContain("package=");
  });
});
