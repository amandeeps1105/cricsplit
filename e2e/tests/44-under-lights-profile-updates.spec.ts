import { expect, LAPTOP, makeTeam, newPerson, openFold, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Under Lights, group 5 (owner, 23 Dec 2026): Profile, Help, Updates (Notifications and Activity) and Are You Playing. */
function ready(name: string) {
  const who = newPerson(name);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${who.auth}'`);
  return who;
}
const idOf = (who: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${who.auth}'`);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

test.describe("Under Lights: Profile, Updates, Are You Playing", () => {
  test("Log Out and Delete Account stand out from the page under a mouse", async ({ as }) => {
    const page = await as("rahul", LAPTOP);
    await page.goto("/profile");
    // The page behind them is 230 to 245 bright.
    const luma = (c: string) => { const [r, g, b] = c.match(/[\d.]+/g)!.map(Number); return 0.3 * r + 0.59 * g + 0.11 * b; };
    const hovered = page.getByRole("button", { name: "Log out" });
    await hovered.hover();
    await expect.poll(async () => luma(await hovered.evaluate((el) => getComputedStyle(el).backgroundColor))).toBeLessThan(222);
    const del = page.getByRole("link", { name: "Delete account" });
    await del.hover();
    await expect(del).toHaveCSS("background-color", "rgb(253, 236, 234)");
  });

  test("Form: Home's grade and the grade on Profile both open What Form Means", async ({ as }) => {
    const page = await as("rahul");
    const means = page.locator("details#form"), list = page.getByTestId("form-list");
    await page.goto("/dashboard");
    await page.getByRole("link", { name: /^Your Form/ }).click();
    await expect(page).toHaveURL(/\/profile#form$/);
    await expect(means).toHaveAttribute("open", "");
    await expect(list).toBeInViewport();
    // Only the word is the link, not the circle (owner, 26 Dec 2026).
    await expect(page.getByTestId("profile-form").getByRole("img", { name: /^Form / })).toBeVisible();
    await expect(page.getByTestId("profile-form").getByRole("link").getByRole("img")).toHaveCount(0);
    // On Profile: closed, then opened from the line under the name, again and again.
    await means.locator("summary").click();
    await expect(means).not.toHaveAttribute("open", "");
    for (let n = 0; n < 2; n++) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.getByTestId("profile-form")).toContainText(/^Form :/);
      await page.getByTestId("profile-form").getByRole("link").click();
      await expect(means).toHaveAttribute("open", "");
      await expect(list).toBeInViewport();
      await means.locator("summary").click();
      await expect(means).not.toHaveAttribute("open", "");
    }
  });

  test("Profile: Form at the top, one section open at a time, and links open the right one", async ({ as }) => {
    const me = ready("Look Profile " + uid());
    const page = await as(me);
    await page.goto("/profile");
    await expect(page.getByTestId("profile-name")).toHaveText(me.name);
    await expect(page.getByTestId("profile-form")).toHaveText(/^Form :\s*Not rated yet$/);
    // The photo starts level with the name.
    const pic = (await page.getByLabel("Add photo").locator("xpath=ancestor::div[1]").boundingBox())!, who = (await page.getByTestId("profile-name").boundingBox())!;
    expect(Math.abs(pic.y - who.y)).toBeLessThan(6);
    await expect(page.getByRole("group", { name: "Your record" })).toContainText("Matches0");
    await expect(page.locator("details.fold[open]")).toHaveCount(0);
    await openFold(page, "Your Details");
    await openFold(page, "Login Details");
    await expect(page.locator("details.fold[open]")).toHaveCount(1);
    // Coming back from an email link or a number change: Login Details is open, with the message.
    await page.goto("/profile?email=expired");
    await expect(page.getByRole("alert").filter({ hasText: "That link has expired" })).toBeVisible();
    // "Add UPI ID" and "add your email" links go straight to the box.
    await page.goto("/privacy");
    await page.goto("/profile#details");
    await expect(page.getByRole("textbox", { name: /UPI ID/ })).toBeVisible();
    await page.goto("/privacy");
    await page.goto("/profile#email");
    await expect(page.locator("#email")).toBeInViewport();
  });

  test("Updates: the two tabs swap in place, so Back goes to the screen before", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/teams");
    await page.getByRole("link", { name: /^Notifications/ }).click();
    await expect(page.getByRole("heading", { name: "Updates" })).toBeVisible();
    await page.getByRole("tab", { name: "Activity" }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(page.getByRole("tab", { name: "Activity" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toContainText("Your share");
    await page.getByRole("tab", { name: "Notifications" }).click();
    await expect(page).toHaveURL(/\/notifications$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/teams$/);
  });

  test("Are You Playing: one list, In first and who hasn't replied last; nothing scrolls sideways", async ({ as }) => {
    const cap = ready("Ask Captain " + uid()), ann = ready("Ann " + uid()), bob = ready("Bob " + uid());
    const { team } = await makeTeam(cap, "Ask XI " + uid(), [ann, bob]);
    const q = await rpc<string>(cap, "ask_availability", { p_team: team, p_opponent: "Lions", p_venue: "Test Ground", p_match_date: day(5),
      p_start_time: "07:00", p_needed: 11, p_reply_by: new Date(Date.now() + 3 * 86400_000).toISOString() });
    const id = typeof q === "string" ? q : sqlValue(`select id from availability_questions where team_id = '${team}'`);
    const page = await as(bob);
    await page.goto(`/playing/${id}`);
    await expect(page.getByRole("heading", { name: "Are You Playing?" })).toBeVisible();
    await page.getByRole("button", { name: "In", exact: true }).click();
    const rows = page.getByRole("list", { name: "Everyone's answers" }).getByRole("listitem");
    await expect(rows.first()).toContainText(`${bob.name} (you)`);
    await expect(rows.first()).toContainText("In");
    await expect(rows.last()).toContainText("Hasn't replied");
    expect(idOf(bob)).toBeTruthy();
    for (const width of [360, 390, 768]) for (const path of [`/playing/${id}`, "/profile", "/help", "/notifications", "/activity"]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  });
});
