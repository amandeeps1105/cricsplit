import { expect, press, sql, test, uid } from "./helpers";

test.describe("Announcements", () => {
  test.afterEach(() => { sql(`update announcements set ended_at = now() where ended_at is null`); });

  test("the admin posts one; it shows on the landing page and players' Home; closing hides it; taking it down removes it", async ({ as }) => {
    const title = "Ground change " + uid();
    const admin = await as("admin");
    await admin.goto("/admin/announcements");
    await expect(admin.getByText("No announcement is showing.")).toBeVisible();
    await admin.getByLabel("Title").fill(title);
    await admin.getByLabel("Message").fill("Sunday's match moves to Sector 21.\nBring whites.");
    await press(admin, "Post announcement");
    await expect(admin.getByText("Posted. It shows straight away.")).toBeVisible();
    await admin.reload();
    await expect(admin.getByRole("region", { name: "Showing now" }).getByText(title)).toBeVisible();

    // Visitors see it on the landing page.
    const visitor = await as(null);
    await visitor.goto("/");
    const banner = visitor.getByRole("complementary", { name: "Announcement" });
    await expect(banner.getByText(title)).toBeVisible();
    await expect(banner.getByText("Bring whites.")).toBeVisible();

    // A player sees it on Home and can close it; it stays closed after a reload.
    const player = await as("rahul");
    await player.goto("/dashboard");
    const home = player.getByRole("complementary", { name: "Announcement" });
    await expect(home.getByText(title)).toBeVisible();
    await home.getByRole("button", { name: "Close announcement" }).click();
    await expect(home).toHaveCount(0);
    await player.reload();
    await expect(player.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(player.getByRole("complementary", { name: "Announcement" })).toHaveCount(0);

    // Taken down: gone for visitors too.
    await press(admin, "Take down");
    await expect(admin.getByText("No announcement is showing.")).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole("heading", { level: 1, name: "The match ends at six. Asking for the money goes on all week." })).toBeVisible();
    await expect(visitor.getByRole("complementary", { name: "Announcement" })).toHaveCount(0);
  });

  test("a Home-only announcement doesn't show on the landing page", async ({ as }) => {
    const title = "Players only " + uid();
    const admin = await as("admin");
    await admin.goto("/admin/announcements");
    await admin.getByLabel("Title").fill(title);
    await admin.getByLabel("Message").fill("Fees go up next month.");
    await admin.getByRole("radio", { name: /Players' Home/ }).check();
    await press(admin, "Post announcement");
    await expect(admin.getByText("Posted. It shows straight away.")).toBeVisible();
    const player = await as("neha");
    await player.goto("/dashboard");
    await expect(player.getByText(title)).toBeVisible();
    const visitor = await as(null);
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1, name: "The match ends at six. Asking for the money goes on all week." })).toBeVisible();
    await expect(visitor.getByText(title)).toHaveCount(0);
  });
});
