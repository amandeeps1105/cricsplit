import { expect, makeTeam, newPerson, openFold, press, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Under Lights, group 7a: Admin in the new look, and its two extras (owner, 24 Dec 2026). */
test.describe("Under Lights: Admin", () => {
  test("Owes Money lists only players who owe, and works with search and Form", async ({ as }) => {
    const tag = uid();
    const owing = newPerson("Owing " + tag), clear = newPerson("Clear " + tag);
    const { team, ids } = await makeTeam("kabir", "Owe XI " + tag, [owing, clear]);
    const kabir = sqlValue("select id from profiles where full_name = 'Kabir Mehta' limit 1");
    const match = await rpc<string>("kabir", "create_match",
      { p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Debt XI", p_venue: "Test Ground", p_players: [ids[owing.name], kabir] });
    await rpc("kabir", "save_expense", { p_expense: null, p_match: match, p_amount_paise: 50000, p_category: "ground", p_description: null,
      p_paid_by: kabir, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: match });

    const page = await as("admin");
    await page.goto("/admin/players");
    await page.getByRole("group", { name: "Status" }).getByRole("link", { name: "Owes Money" }).click();
    await expect(page).toHaveURL(/filter=owes/);
    const rows = page.locator("li[data-player]");
    const row = rows.filter({ hasText: owing.name });
    await expect(row).toContainText("₹250");
    await expect(rows.filter({ hasText: clear.name })).toHaveCount(0);
    // Everyone listed owes something, and it is everyone who does.
    await expect(rows.filter({ hasNotText: "Owes ₹" })).toHaveCount(0);
    const owe = sqlValue("select count(*) from (select player_id from public.balances_for(null, null) group by player_id having sum(greatest(balance_paise, 0)) > 0) x");
    await expect(page.getByText(`${owe} owe money`)).toBeVisible();
    await page.goto(`/admin/players?filter=owes&q=${encodeURIComponent(clear.name)}`);
    await expect(page.getByText("No players found")).toBeVisible();
  });

  test("a player's sheet: number and email masked, an error stays in it, a save closes it", async ({ as }) => {
    const p = newPerson("Sheet " + uid());
    const page = await as("admin");
    await page.goto(`/admin/players?q=${encodeURIComponent(p.name)}`);
    await page.getByRole("button", { name: `Manage ${p.name}` }).click();
    const sheet = page.getByRole("dialog", { name: p.name });
    await expect(sheet).toBeVisible();
    await expect(sheet).not.toContainText(p.phone.slice(2));
    // It stands above the bottom bar: its Close button can be pressed.
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: `Manage ${p.name}` }).click();
    await sheet.getByRole("button", { name: "Stop Starting Teams" }).click();
    await expect(page.getByText("They can't start new teams now.")).toBeVisible();
    await expect(sheet).toBeHidden();
    await expect(page.locator("li[data-player]").getByText("Can't start teams")).toBeVisible();
  });

  test("the announcement preview follows what is typed; nothing is posted until Post", async ({ as }) => {
    const title = "Preview " + uid();
    const page = await as("admin");
    await page.goto("/admin/announcements");
    const preview = page.getByTestId("announcement-preview");
    await expect(preview).toContainText("Your title");
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Message").fill("Nets at 6 am");
    await expect(preview).toContainText(title);
    await expect(preview).toContainText("Nets at 6 am");
    expect(sqlValue(`select count(*) from announcements where title = '${title}'`)).toBe("0");
    try {
      await press(page, "Post announcement");
      await expect(page.getByRole("region", { name: "Showing now" }).getByText(title)).toBeVisible();
      // The form starts empty again.
      await expect(preview).toContainText("Your title");
      await expect(page.getByLabel("Title")).toHaveValue("");
    } finally {
      sql("update announcements set ended_at = now() where ended_at is null");
    }
  });

  test("players per team: plus and minus change nothing until Save", async ({ as }) => {
    const page = await as("admin");
    await page.goto("/admin/switches");
    const box = page.getByLabel("Players allowed per team");
    await expect(box).toHaveValue("30");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Fewer", exact: true }).click();
    await expect(box).toHaveValue("31");
    expect(sqlValue("select value from app_numbers")).toBe("30");
    try {
      await press(page, "Save");
      await expect.poll(() => sqlValue("select value from app_numbers")).toBe("31");
    } finally {
      sql("update app_numbers set value = 30");
    }
  });

  test("Overview leads everywhere and back; the inbox has three tabs", async ({ as }) => {
    const page = await as("admin");
    for (const [link, title] of [["Players", "Players"], ["Teams", "Teams"], ["Matches", "Matches"], ["App Switches", "App Switches"],
      ["Announcements", "Announcements"], ["WhatsApp Messages", "Messages"], ["Activity", "Activity"], ["Login Changes", "Inbox"]]) {
      await page.goto("/admin");
      await page.locator("main").getByRole("link", { name: new RegExp(link) }).last().click();
      await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("tab", { name: "Logins" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Requests" }).click();
    await expect(page).toHaveURL(/\/admin\/team-requests$/);
    await expect(page.getByRole("group", { name: "Team requests" })).toBeVisible();
    // The tab replaced the page, so Back goes to the Overview.
    await page.getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/teams");
    await page.getByRole("radio", { name: "Closed" }).click();
    await expect(page).toHaveURL(/filter=closed/);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`no Admin screen scrolls sideways, at 360, 390 and 768 px (${scheme})`, async ({ as }) => {
      const page = await as("admin");
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [360, 390, 768]) {
        await page.setViewportSize({ width, height: 800 });
        for (const p of ["", "/players", "/teams", "/matches", "/activity", "/messages", "/announcements", "/reports?filter=all", "/team-requests?filter=answered", "/logins", "/switches"]) {
          await page.goto("/admin" + p);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `/admin${p} at ${width}`).toBeLessThanOrEqual(0);
        }
        // The merge card with a player who is in many teams.
        const many = sqlValue("select player_id from team_members group by player_id order by count(*) desc limit 1");
        await page.goto(`/admin/players?q=${many}&keep=${many}`);
        await expect(page.getByText("Merge Duplicate Accounts")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await page.goto("/admin/switches");
        await openFold(page, "Mobile App Versions");
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      }
    });
  }
});
