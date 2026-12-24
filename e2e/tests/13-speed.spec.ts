import { expect, sql, sqlValue, test, openFold } from "./helpers";

test.describe("Speed", () => {
  test("the admin's taps are timed (kind of screen only) and shown on the admin page; players' aren't", async ({ as }) => {
    sql("delete from nav_timings");
    const player = await as("rahul");
    await player.goto("/dashboard");
    await player.locator("nav[aria-label='Main']").getByRole("link", { name: "Teams", exact: true }).click();
    await expect(player).toHaveURL(/\/teams$/);
    await player.waitForTimeout(500);
    expect(sqlValue("select count(*) from nav_timings")).toBe("0");

    const admin = await as("admin");
    await admin.goto("/dashboard");
    await admin.waitForLoadState("networkidle");
    await admin.locator("nav[aria-label='Main']").getByRole("link", { name: "Teams", exact: true }).click();
    await expect(admin).toHaveURL(/\/teams$/);
    await expect.poll(() => sqlValue("select route from nav_timings order by id desc limit 1")).toBe("/teams");
    await admin.goto("/admin/switches");
    await openFold(admin, "Speed on Your Phone");
    const speed = admin.locator("#speed");
    await expect(speed).toContainText("Teams");
    await expect(speed).toContainText(/\d\.\d s/);
  });

  test("going back to a tab you just left is instant: no outline", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/dashboard");
    await expect(page.getByTestId("home-amount")).toBeVisible();
    const tabs = page.locator("nav[aria-label='Main']");
    await tabs.getByRole("link", { name: "Teams", exact: true }).click();
    await expect(page).toHaveURL(/\/teams$/);
    // Watch for any outline from here on.
    await page.evaluate(() => {
      (window as unknown as { sawOutline: boolean }).sawOutline = false;
      new MutationObserver(() => {
        if (document.querySelector("[data-skeleton]")) (window as unknown as { sawOutline: boolean }).sawOutline = true;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await tabs.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("home-amount")).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { sawOutline: boolean }).sawOutline)).toBe(false);
  });

  test("a slow tab shows its outline after a moment, then the screen", async ({ as }) => {
    const page = await as("rahul");
    // Make the Payments screen slow to arrive, including its preparation in the background.
    await page.route(/\/payments(\?|$)/, async (route) => {
      if (route.request().isNavigationRequest() && !route.request().headers()["rsc"]) return route.continue();
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await page.goto("/dashboard");
    await expect(page.getByTestId("home-amount")).toBeVisible();
    await page.locator("nav[aria-label='Main']").getByRole("link", { name: "Payments", exact: true }).click();
    await expect(page.locator("[data-skeleton]")).toBeVisible();
    await expect(page).toHaveURL(/\/payments$/, { timeout: 15_000 });
    await expect(page.locator("[data-skeleton]")).toHaveCount(0, { timeout: 15_000 });
  });
});

