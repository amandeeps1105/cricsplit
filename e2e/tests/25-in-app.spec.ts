import { expect, test } from "./helpers";

/** Pretend to be a given browser (the page reads navigator.userAgent). */
const asBrowser = (ua: string) => `Object.defineProperty(navigator, "userAgent", { get: () => ${JSON.stringify(ua)} });`;

const IOS_WA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/24.25";
const ANDROID_WA = "Mozilla/5.0 (Linux; Android 14; SM-A146U; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 WhatsApp/2.24.25";

test.describe("Links opened inside WhatsApp", () => {
  test("iPhone: a strip says how to open it in Safari", async ({ as }) => {
    const page = await as(null);
    await page.addInitScript(asBrowser(IOS_WA));
    await page.goto("/login");
    const strip = page.getByTestId("in-app-strip");
    await expect(strip).toContainText("You're inside WhatsApp");
    await expect(strip).toContainText("Open in Safari");
    await strip.getByRole("button", { name: "Hide this" }).click();
    await expect(strip).toHaveCount(0);
  });

  test("Android: the page is handed to the phone once, then a strip offers it again", async ({ as }) => {
    const page = await as(null);
    await page.addInitScript(asBrowser(ANDROID_WA));
    // The hand-off has been tried this visit (a real phone would have left WhatsApp already).
    await page.addInitScript(() => sessionStorage.setItem("cricsplit-handoff-tried", "1"));
    await page.goto("/login");
    const link = page.getByTestId("in-app-strip").getByRole("link", { name: "Open in your browser" });
    await expect(link).toHaveAttribute("href", /^intent:\/\/[^#]+\/login#Intent;scheme=https;/);
  });

  test("Android: an app's built-in browser that doesn't name itself (WhatsApp, 4 Dec) is handed on too", async ({ as }) => {
    const page = await as(null);
    await page.addInitScript(asBrowser("Mozilla/5.0 (Linux; Android 14; CPH2611 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36"));
    await page.addInitScript(() => sessionStorage.setItem("cricsplit-handoff-tried", "1"));
    await page.goto("/login");
    const strip = page.getByTestId("in-app-strip");
    await expect(strip).toContainText("You're inside another app");
    await expect(strip.getByRole("link", { name: "Open in your browser" })).toHaveAttribute("href", /^intent:\/\/[^#]+\/login#Intent;/);
  });

  test("normal browsers and the app's check page see nothing", async ({ as }) => {
    const page = await as(null);
    await page.goto("/login");
    await expect(page.getByLabel("Mobile number")).toBeVisible();
    await expect(page.getByTestId("in-app-strip")).toHaveCount(0);
    await page.addInitScript(asBrowser(ANDROID_WA));
    await page.goto("/bot-check");
    await expect(page).toHaveURL(/\/bot-check$/);
    await expect(page.getByTestId("in-app-strip")).toHaveCount(0);
  });
});

test("the site proves the Android app is ours (App Links), with no login redirect", async ({ as }) => {
  const page = await as(null);
  const res = await page.request.get("/.well-known/assetlinks.json", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/json");
  const body = await res.json();
  expect(body[0].target.package_name).toBe("com.cricsplit.app.beta");
  expect(body[0].target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});
