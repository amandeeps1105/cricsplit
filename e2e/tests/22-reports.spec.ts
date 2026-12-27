import { expect, makeTeam, openMore, newPerson, press, rpc, sql, sqlValue, test, uid } from "./helpers";

test.describe("Security round, group 3b: reports and money disputes", () => {
  test("a player disputes a match; the captain sees it; the admin resolves it and the player hears", async ({ as }) => {
    const cap = newPerson(`Dispute Captain ${uid()}`);
    const player = newPerson(`Dispute Player ${uid()}`);
    sql(`update profiles set history_consent_at = now() where auth_user_id in ('${cap.auth}', '${player.auth}')`);
    const { team, ids } = await makeTeam(cap, "Dispute XI " + uid(), [{ name: player.name, phone: player.phone }]);
    const capId = sqlValue(`select id from profiles where auth_user_id = '${cap.auth}'`);
    const match = await rpc<string>(cap, "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Rivals", p_venue: "Main Ground",
      p_players: [capId, ids[player.name]],
    });

    // The player reports from the match page.
    const page = await as(player);
    await page.goto(`/matches/${match}`);
    await openMore(page);
    await page.getByRole("link", { name: "Report a problem with this match" }).click();
    await expect(page.getByTestId("report-about")).toContainText("vs Rivals");
    await page.getByLabel("I didn't play this match").check();
    await page.getByLabel(/A few words/).fill("I was away that weekend");
    await press(page, "Send to CricSplit");
    await expect(page).toHaveURL(/\/profile\/reports\?sent=1/);
    await expect(page.getByText(/CricSplit will look into it/)).toBeVisible();
    await expect(page.locator("[data-report]").first()).toContainText("You reported");
    await expect(page.locator("[data-report]").first()).toContainText("I didn't play this match");
    await expect(page.locator("[data-report]").first()).toContainText("No decision yet");

    // The captain sees it on the team's Payments page, and in the bell.
    const captain = await as(cap);
    await captain.goto(`/teams/${team}/payments`);
    const disputes = captain.getByRole("list", { name: "Disputes" });
    await expect(disputes).toContainText(`${player.name} reported`);
    await expect(disputes).toContainText("I didn't play this match");
    await expect(disputes).toContainText("I was away that weekend");
    // The match is a row to tap (27 Dec 2026), for the captain and for the player.
    await expect(disputes.getByRole("link", { name: /vs Rivals.*Main Ground/ })).toHaveAttribute("href", `/matches/${match}`);
    await expect(page.locator("[data-report]").first().getByRole("link", { name: /vs Rivals.*Dispute XI/ })).toHaveAttribute("href", `/matches/${match}`);
    await expect(disputes).toContainText("No decision yet");
    expect(sqlValue(`select count(*) from notifications where player_id = '${capId}' and kind = 'dispute_raised'`)).toBe("1");

    // The admin resolves it with a note.
    const admin = await as("admin");
    await admin.goto("/admin/reports");
    const card = admin.locator("[data-admin-report]", { hasText: player.name });
    await expect(card).toContainText("Money dispute");
    await card.getByLabel(/^Note/).fill("Checked with the captain; he will fix your share");
    await card.getByLabel("What").selectOption("resolved");
    await card.getByRole("button", { name: "Save" }).click();
    await expect(admin.locator("[data-admin-report]", { hasText: player.name })).toHaveCount(0);

    // The captain and the player see the outcome.
    await captain.reload();
    await expect(disputes).toContainText("CricSplit decided");
    await expect(disputes).toContainText("he will fix your share");
    await page.goto("/profile/reports");
    await expect(page.locator("[data-report]").first()).toContainText("CricSplit decided");
    await expect(page.locator("[data-report]").first()).toContainText("he will fix your share");
    expect(sqlValue(`select title from notifications n join profiles p on p.id = n.player_id
                     where p.auth_user_id = '${player.auth}' and n.kind = 'report_closed'`)).toBe("Your dispute was resolved");
  });

  test("a player reports a teammate from Players; only CricSplit sees it; he can take it back", async ({ as }) => {
    const cap = newPerson(`Report Captain ${uid()}`);
    const player = newPerson(`Report Player ${uid()}`);
    const { team } = await makeTeam(cap, "Report XI " + uid(), [{ name: player.name, phone: player.phone }]);
    const page = await as(player);
    await page.goto(`/teams/${team}/players`);
    await page.getByRole("button", { name: `More options for ${cap.name}` }).click();
    await page.getByRole("link", { name: "Report", exact: true }).click();
    await expect(page.getByTestId("report-about")).toHaveText(cap.name);
    await expect(page.getByText(/Only CricSplit sees this report/)).toBeVisible();
    // "Something else" needs a note (asked for before sending).
    await page.getByLabel("Something else", { exact: true }).check();
    await expect(page.getByLabel("Say what the problem is")).toHaveAttribute("required", "");
    await page.getByLabel("Say what the problem is").fill("Keeps changing the costs after the match");
    await press(page, "Send to CricSplit");
    await expect(page).toHaveURL(/\/profile\/reports/);
    // The captain's team page shows no disputes (a report about a player is only for CricSplit).
    const captain = await as(cap);
    await captain.goto(`/teams/${team}/payments`);
    await expect(captain.getByRole("list", { name: "Disputes" })).toHaveCount(0);
    // Take it back.
    await page.getByRole("button", { name: "Take it back" }).click();
    await press(page, "Take it back");
    await expect(page.locator("[data-report]")).toHaveCount(0);
  });
});
