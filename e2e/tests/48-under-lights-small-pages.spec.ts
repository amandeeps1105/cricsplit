import { expect, fits, makeTeam, newPerson, PEOPLE, rpc, sql, sqlValue, test, tokenFor, uid } from "./helpers";

/** Under Lights, group 7b: the pages the design didn't draw, from the pictures the owner approved on 24 Dec 2026. */
test.describe("Under Lights: the smaller pages", () => {
  test("Welcome and the join link", async ({ as }) => {
    const p = newPerson("Fresh Face");
    const { team } = await makeTeam("amandeep", "Invite XI " + uid(), [p]);
    const page = await as(p);
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { level: 1, name: "Welcome to CricSplit" })).toBeVisible();
    await expect(page.getByText("Your captain already added you.")).toBeVisible();
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await fits(page, "welcome");

    const [{ token }] = await rpc<{ token: string }[]>("amandeep", "share_join_link", { p_team: team });
    const visitor = await as(null);
    await visitor.goto(`/join/${token}`);
    await expect(visitor.getByRole("link", { name: "Log in to join" })).toBeVisible();
    await fits(visitor, "join-visitor");
    const player = await as("neha");
    await player.goto(`/join/${token}`);
    await expect(player.getByRole("button", { name: "Ask to join" })).toBeVisible();
    await fits(player, "join-player");
  });

  test("a Google login without a number is asked for one", async ({ as }) => {
    const auth = crypto.randomUUID();
    sql(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('${auth}', '${uid()}@cricsplit.test', now(), '{"full_name":"Google Player"}')`);
    const page = await as({ auth, phone: "" });
    await page.goto("/verify-phone");
    await expect(page.getByLabel("Mobile number")).toBeVisible();
    await fits(page, "verify-phone");
    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    await expect(page.getByText("Enter your 10-digit mobile number.")).toBeVisible();
  });

  test("account pages: number, logins, reports, report, delete", async ({ as }) => {
    const page = await as("rahul");
    const match = sqlValue("select m.id from matches m join teams t on t.id = m.team_id where t.name = 'Office XI' and m.opponent = 'Infosys'");
    for (const [path, name, title] of [
      ["/profile/number", "number", "Change Your Number"], ["/profile/logins", "logins", "Your Logins"], ["/profile/reports", "reports", "Your Reports"],
      [`/report?match=${match}`, "report", "Report a Problem"], ["/profile/delete", "delete", "Delete Your Account"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole("link", { name: "Back", exact: true })).toBeVisible();
      await fits(page, name);
    }
    // Nothing on Delete Account is hidden behind a tap.
    for (const t of ["What gets erased", "What stays", "What we remember for 12 months", "Signing up again"]) await expect(page.getByText(t, { exact: true })).toBeVisible();
    // A captain has to hand over first.
    const captain = await as("amandeep");
    await captain.goto("/profile/delete");
    await expect(captain.getByText("First hand over captaincy of:")).toBeVisible();
    await fits(captain, "delete-captain");
  });

  test("legal pages, email links and a page that isn't there", async ({ as }) => {
    const page = await as(null);
    for (const [path, name] of [["/terms", "terms"], ["/privacy", "privacy"], ["/licences", "licences"], ["/email-confirmed?status=confirmed", "email-ok"],
      ["/email-confirmed?status=expired", "email-expired"], ["/account/confirm-change?t=x", "confirm-bad"]]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await fits(page, name);
    }
    const player = await as("rahul");
    const res = await player.goto("/nothing-here");
    expect(res?.status()).toBe(404);
    await expect(player.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeVisible();
    await expect(player.locator("[data-tabbar]")).toBeVisible();
    await fits(player, "not-found");
  });

  test("a page that fails: the bottom bar stays, and Try again opens it once it works", async ({ browser }) => {
    // Not through as(): a failed page is what this is about, and as() counts it as a fault.
    const who = PEOPLE.rahul;
    const session = { access_token: tokenFor("rahul"), refresh_token: "e2e", token_type: "bearer", expires_in: 31536000,
      expires_at: 4102444800, user: { id: who.auth, aud: "authenticated", role: "authenticated" } };
    const context = await browser.newContext({ ...(test.info().project.use as object) });
    await context.addInitScript(() => { try { sessionStorage.setItem("cs-splash-seen", "1"); localStorage.setItem("cs-tour-done", "1"); } catch {} });
    await context.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
    const page = await context.newPage();
    // The database's answer about a join link breaks, then works again.
    const reload = "notify pgrst, 'reload schema'";
    sql(`alter function public.join_link_info(text) rename to join_link_info_off; ${reload}`);
    try {
      await expect.poll(async () => { await page.goto(`/join/${"x".repeat(24)}`); return page.getByRole("heading", { level: 1 }).innerText(); }, { timeout: 30_000 }).toBe("Something Went Wrong");
      await expect(page.locator("[data-tabbar]")).toBeVisible();
      await fits(page, "error");
    } finally {
      sql(`alter function public.join_link_info_off(text) rename to join_link_info; ${reload}`);
    }
    await expect.poll(async () => {
      const again = page.getByRole("button", { name: "Try again" });
      if (await again.isVisible()) await again.click();
      await page.waitForTimeout(500);
      return page.getByRole("heading", { level: 1 }).innerText();
    }, { timeout: 30_000 }).toBe("This Link Doesn't Work");
    await context.close();
  });
});
