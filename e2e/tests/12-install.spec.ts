import { expect, test } from "./helpers";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPHONE_WHATSAPP = IPHONE_SAFARI.replace("Safari/604.1", "WhatsApp/2.24.1");
const card = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Add CricSplit to your Home Screen" });

test.describe("Add to Home Screen", () => {
  test("Android: the install button opens the phone's own box; then the card goes", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/dashboard");
    // Without Chrome's offer yet: the menu steps.
    await expect(card(page)).toContainText("Add to Home screen");
    // Chrome offers it: our button uses it.
    await page.evaluate(() => {
      (window as unknown as { __csInstall: unknown }).__csInstall = {
        prompt: async () => { (window as unknown as { prompted: boolean }).prompted = true; },
        userChoice: Promise.resolve({ outcome: "accepted" }),
      };
      window.dispatchEvent(new Event("cs-installable"));
    });
    await card(page).getByRole("button", { name: "Install CricSplit" }).click();
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
  });

  test("iPhone Safari gets the two steps; Not now hides it", async ({ as }) => {
    const page = await as("rahul");
    await page.context().addInitScript((ua) => Object.defineProperty(navigator, "userAgent", { get: () => ua }), IPHONE_SAFARI);
    await page.goto("/dashboard");
    await expect(card(page)).toContainText("Tap Share");
    await expect(card(page)).toContainText("Add to Home Screen");
    await card(page).getByRole("button", { name: "Not now" }).click();
    await expect(card(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(/You owe/).first()).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test("iPhone inside WhatsApp is told to open Safari", async ({ as }) => {
    const page = await as("neha");
    await page.context().addInitScript((ua) => Object.defineProperty(navigator, "userAgent", { get: () => ua }), IPHONE_WHATSAPP);
    await page.goto("/dashboard");
    await expect(card(page)).toContainText("works from Safari");
  });

  test("already installed: no card", async ({ as }) => {
    const page = await as("vikram");
    await page.emulateMedia({ media: "screen" });
    await page.context().addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes("display-mode: standalone") ? ({ matches: true } as MediaQueryList) : real(q));
    });
    await page.goto("/dashboard");
    await expect(page.getByText(/You owe/).first()).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test("the Home Screen icon starts at an outline that opens Home (or login when logged out)", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/start.html");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/You owe/).first()).toBeVisible();
    const visitor = await as(null);
    await visitor.goto("/start.html");
    await expect(visitor).toHaveURL(/\/login/);
    const manifest = await (await page.request.get("/manifest.webmanifest")).json();
    expect(manifest.start_url).toBe("/start.html");
  });

  test("the outline is answered from the phone, even with no network", async ({ browser, baseURL }) => {
    // This test lets the background helper run (the others block it).
    const context = await browser.newContext({ serviceWorkers: "allow", baseURL });
    const page = await context.newPage();
    await page.goto("/offline.html");
    await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).includes("cs-shell-v4") &&
      !!(await (await caches.open("cs-shell-v4")).match("/start.html")))).toBe(true);
    await context.setOffline(true);
    await page.evaluate(() => sessionStorage.removeItem("cs-open-at"));
    await page.goto("/start.html");
    // The outline ran from the phone (it notes when it opened), then tried Home and,
    // with no network, landed on the offline page.
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("cs-open-at"))).not.toBeNull();
    await context.close();
  });
});

