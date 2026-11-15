import { expect, sql, sqlValue, test } from "./helpers";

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
    await admin.goto("/admin");
    const speed = admin.getByRole("region", { name: "Speed on your phone" });
    await expect(speed).toContainText("Teams");
    await expect(speed).toContainText(/\d\.\d s/);
  });
});
