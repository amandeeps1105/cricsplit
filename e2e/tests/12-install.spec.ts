import { expect, sql, sqlValue, test } from "./helpers";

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
    await expect(page.getByTestId("home-amount")).toBeVisible();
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
    await expect(page.getByTestId("home-amount")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test("the Home Screen icon starts at an outline that opens Home (or login when logged out)", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/start.html");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("home-amount")).toBeVisible();
    const visitor = await as(null);
    await visitor.goto("/start.html");
    await expect(visitor).toHaveURL(/\/login/);
    const manifest = await (await page.request.get("/manifest.webmanifest")).json();
    expect(manifest.start_url).toBe("/start.html");
  });

  test("the opening is short: all in place by 1.2 s, Home asked for at 1.6 s, at once with Reduce motion; timed for the admin", async ({ as }) => {
    const page = await as("rahul");
    // Timed from outside: with Reduce motion the page moves on before it could be asked anything.
    let arrived = 0, asked = 0;
    page.on("response", (r) => { if (r.url().endsWith("/start.html")) arrived = Date.now(); });
    page.on("request", (r) => { if (r.isNavigationRequest() && r.url().endsWith("/dashboard")) asked = Date.now(); });
    await page.goto("/start.html", { waitUntil: "commit" });
    const ends = await page.waitForFunction(() => {
      const all = document.getAnimations().map((a) => Number(a.effect!.getComputedTiming().endTime));
      return all.length > 10 ? Math.max(...all) : 0;
    });
    expect(await ends.jsonValue()).toBeLessThanOrEqual(1200);
    await expect(page.getByTestId("home-amount")).toBeVisible();
    expect(asked - arrived).toBeGreaterThanOrEqual(1500);
    expect(asked - arrived).toBeLessThan(2600);
    await page.emulateMedia({ reducedMotion: "reduce" });
    asked = 0;
    await page.goto("/start.html", { waitUntil: "commit" });
    await expect.poll(() => asked).toBeGreaterThan(0);
    expect(asked - arrived).toBeLessThan(1000);
    await expect(page.getByTestId("home-amount")).toBeVisible();

    // Only the admin's own openings are timed: asked for, visible, ready.
    sql("delete from nav_timings where route like '/open%'");
    const admin = await as("admin");
    await admin.goto("/start.html");
    await expect(admin.getByTestId("home-amount")).toBeVisible();
    await expect.poll(() => sqlValue("select string_agg(route, ' ' order by route) from nav_timings where route like '/open%'"))
      .toBe("/open /open/asked /open/server /open/visible");
    const ms = (r: string) => Number(sqlValue(`select ms from nav_timings where route = '${r}'`));
    expect(ms("/open/asked")).toBeLessThanOrEqual(ms("/open/visible"));
    expect(ms("/open/visible")).toBeLessThanOrEqual(ms("/open"));
  });

  test("the outline is answered from the phone, even with no network", async ({ browser, baseURL }) => {
    // This test lets the background helper run (the others block it).
    const context = await browser.newContext({ serviceWorkers: "allow", baseURL });
    const page = await context.newPage();
    await page.goto("/offline.html");
    await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).includes("cs-shell-v7") &&
      !!(await (await caches.open("cs-shell-v7")).match("/start.html")))).toBe(true);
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

