import { expect, lastEmailCode, makeTeam, newPerson, PEOPLE, rpc, sql, sqlValue, test, uid, openFold } from "./helpers";

const admin = PEOPLE.admin;

test.describe("Admin panel, phase 2", () => {
  test("the admin pages ask for a fresh WhatsApp code after 30 minutes", async ({ as }) => {
    const page = await as("admin");
    // Start from a browser that hasn't confirmed the admin email yet (an earlier pass on this database may have).
    sql(`delete from email_checks where auth_user_id = '${admin.auth}' and reason = 'admin'`);
    // An account older than 10 minutes (a brand-new one skips the login bookkeeping).
    sql(`update auth.users set created_at = now() - interval '30 days' where id = '${admin.auth}'`);
    sql(`update auth.users set last_sign_in_at = now() - interval '31 minutes' where id = '${admin.auth}'`);
    await page.goto("/admin");
    await expect(page.getByText("Locked. Confirm it's you to open it.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: /admin/i })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Admin sections" })).toHaveCount(0);
    // The database refuses admin data too, whatever the page shows.
    await expect(rpc("admin", "admin_overview")).rejects.toThrow(/admins only/i);

    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    await page.getByLabel("Enter the code we just sent to open the admin pages").fill("123456");
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    // A new admin login also needs a code sent to the admin's email (security round, group 2).
    await expect(page.getByText("One more step: your email")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Admin sections" })).toHaveCount(0);
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel(/Enter the code we emailed/).fill("000000");
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByText("That code didn't work.")).toBeVisible();
    await page.getByLabel(/Enter the code we emailed/).fill(await lastEmailCode(admin.email));
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByRole("navigation", { name: "Admin sections" })).toBeVisible();
    await expect(page.getByText(/Unlocked until/)).toBeVisible();

    // 30 minutes later, still logged in: the WhatsApp code again, but not the email code.
    sql(`update auth.users set last_sign_in_at = now() - interval '31 minutes' where id = '${admin.auth}'`);
    await page.goto("/admin");
    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    await page.getByLabel("Enter the code we just sent to open the admin pages").fill("123456");
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByText(/Unlocked until/)).toBeVisible();
  });

  test("the admin adds and removes a player in someone else's team; dues stay, Activity shows it", async ({ as }) => {
    const name = "Admin Squad " + uid();
    const { team } = await makeTeam("kabir", name);
    const page = await as("admin");
    await page.goto(`/admin/teams?team=${team}&filter=all`);
    const panel = page.locator(`#t-${team}`);
    await openFold(page, "Add a Player");
    await panel.getByLabel("Player's name").fill("Late Joiner");
    const phone = "98" + String(Date.now()).slice(-8);
    await panel.getByLabel("Player's mobile number").fill(phone);
    await panel.getByRole("button", { name: `Add to ${name}` }).click();
    await expect(panel.getByText("Player added.")).toBeVisible();
    const player = sqlValue(`select id from profiles where phone = '91${phone}'`);
    expect(sqlValue(`select status from team_members where team_id = '${team}' and player_id = '${player}'`)).toBe("active");

    // He owes something, then the admin removes him: the dues stay with the team.
    const kabir = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.kabir.auth}'`);
    const match = await rpc<string>("kabir", "create_match",
      { p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Dues XI", p_venue: "Test Ground", p_players: [player, kabir] });
    await rpc("kabir", "save_expense", { p_expense: null, p_match: match, p_amount_paise: 40000, p_category: "ground", p_description: null,
      p_paid_by: kabir, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: match });

    await page.goto(`/admin/teams?team=${team}&filter=all`);
    await openFold(page, "Remove a Player");
    await panel.getByLabel("Remove a player").selectOption({ label: "Late Joiner" });
    await panel.getByRole("button", { name: "Remove from team" }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("Player removed.")).toBeVisible();
    expect(sqlValue(`select status from team_members where team_id = '${team}' and player_id = '${player}'`)).toBe("removed");
    const dues = await rpc<{ player_id: string; balance_paise: number }[]>("kabir", "team_dues", { p_team: team });
    expect(dues.find((d) => d.player_id === player)?.balance_paise).toBe(20000);

    await page.goto(`/admin/activity?team=${team}`);
    await expect(page.getByText("Admin added Late Joiner to the team")).toBeVisible();
    await expect(page.getByText("Admin removed Late Joiner from the team")).toBeVisible();
  });

  test("the admin can stop one player starting teams", async ({ as }) => {
    const person = newPerson("Team Starter " + uid());
    try {
      const page = await as("admin");
      await page.goto(`/admin/players?q=${encodeURIComponent(person.name)}`);
      const row = page.locator("li[data-player]", { hasText: person.name });
      const manage = async (button: string) => {
        const b = row.getByRole("button", { name: button });
        if (!(await b.isVisible())) await row.getByRole("button", { name: /^Manage / }).click();
        await b.click();
      };
      await manage("Stop starting teams");
      await expect(row.getByText("Can't start teams")).toBeVisible();

      const them = await as(person);
      await them.goto("/teams/new");
      await expect(them.getByText("You can't start new teams")).toBeVisible();
      await expect(rpc(person, "create_team", { p_name: "Blocked" })).rejects.toThrow(/can't start new teams/i);

      await manage("Allow starting teams");
      await expect(row.getByText("Can't start teams")).toHaveCount(0);
      await them.goto("/teams/new");
      await expect(them.getByLabel("Team name")).toBeVisible();
    } finally {
      sql(`update profiles set can_create_teams = true where auth_user_id = '${person.auth}'`);
    }
  });

  test("with sign-ups off, new numbers are refused but captain-added players can still log in", async ({ as }) => {
    const { ids } = await makeTeam("kabir", "Signup Team " + uid(), [{ name: "Added Earlier", phone: "97" + String(Date.now()).slice(-8) }]);
    const addedPhone = sqlValue(`select phone from profiles where id = '${ids["Added Earlier"]}'`);
    try {
      const adm = await as("admin");
      await adm.goto("/admin/switches");
      const sw = adm.getByRole("switch", { name: "New players can sign up" });
      await expect(sw).toHaveAttribute("aria-checked", "true");
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "false");

      // A brand-new number: refused before any code, and the screen says why.
      const stranger = await as(null);
      await stranger.goto("/login");
      await stranger.getByLabel(/mobile number/i).fill("96" + String(Date.now()).slice(-8));
      await stranger.getByRole("button", { name: /send code|continue|get code/i }).click();
      await expect(stranger.getByText(/We can't send a code to this number right now/)).toBeVisible();

      // The player the captain added logs in for the first time.
      const added = await as(null);
      await added.goto("/login");
      await added.getByLabel(/mobile number/i).fill(addedPhone.slice(2));
      await added.getByRole("button", { name: /send code|continue|get code/i }).click();
      await added.getByLabel(/code/i).first().fill("123456");
      await added.getByRole("button", { name: /verify|log in|continue/i }).first().click();
      await expect(added).not.toHaveURL(/\/login/);
      expect(sqlValue(`select (auth_user_id is not null)::text from profiles where id = '${ids["Added Earlier"]}'`)).toBe("true");

      await adm.goto(`/admin/activity`);
      await expect(adm.getByText("Admin switched off sign-ups for new players").first()).toBeVisible();
    } finally {
      sql("update app_settings set on_value = true where key = 'signups_open'");
    }
  });
});
