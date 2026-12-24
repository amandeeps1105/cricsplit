import { expect, makeTeam, newPerson, PEOPLE, rpc, sql, sqlValue, test, uid, openFold } from "./helpers";

// W29 (20 Dec 2026): one team per person, 30 players a team, Give up behind a switch.
const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const setSwitch = (key: string, on: boolean) => sql(`update app_settings set on_value = ${on} where key = '${key}'`);

test.describe("Launch rules", () => {
  test("someone who runs a team can't start another, or be made captain elsewhere", async ({ as }) => {
    const tag = uid();
    const cap = newPerson("Solo " + tag);
    const other = newPerson("Other " + tag);
    sql(`update profiles set history_consent_at = now() where auth_user_id in ('${cap.auth}', '${other.auth}')`);
    setSwitch("one_team_only", true);
    try {
      const page = await as(cap);
      await page.goto("/teams/new");
      await expect(page.getByLabel("Team name")).toBeVisible();
      await makeTeam(cap, "Solo XI " + tag);
      await page.goto("/teams/new");
      await expect(page.getByText("You already run a team")).toBeVisible();
      await expect(page.getByLabel("Team name")).toHaveCount(0);
      await page.goto("/teams");
      await expect(page.getByText("Solo XI " + tag).first()).toBeVisible();
      await expect(page.locator('main a[href="/teams/new"]')).toHaveCount(0);

      const { team, ids } = await makeTeam(other, "Other XI " + tag, [{ name: "Solo " + tag, phone: cap.phone }]);
      await expect(rpc(other, "transfer_captaincy", { p_team: team, p_player: ids["Solo " + tag] })).rejects.toThrow(/Solo already runs another team/);
    } finally {
      setSwitch("one_team_only", false);
    }
  });

  test("Give up switched off: the captain can only forgive", async ({ as }) => {
    const tag = uid();
    const runner = newPerson("Leaver " + tag);
    const { team, ids } = await makeTeam("kabir", "Forgive XI " + tag, [{ name: "Leaver " + tag, phone: runner.phone }]);
    const me = pid(PEOPLE.kabir.auth);
    const m = await rpc<string>("kabir", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Rain XI", p_venue: "Test Ground", p_players: [me, ids["Leaver " + tag]],
    });
    await rpc("kabir", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: m });
    expect(await rpc(runner, "request_account_deletion")).toBe("pending");
    setSwitch("give_up_open", false);
    try {
      const page = await as("kabir");
      await page.goto(`/teams/${team}/players`);
      await expect(page.getByText(/The team lets them off \(Forgive\)/)).toBeVisible();
      await expect(page.getByRole("radio", { name: /Give up/ })).toHaveCount(0);
      await page.getByLabel("Reason for writing off").fill("Left the company");
      await page.getByRole("button", { name: "Write off" }).first().click();
      await page.getByRole("button", { name: "Write off", exact: true }).last().click();
      await expect.poll(() => sqlValue(`select write_off_kind from payments where team_id = '${team}' and method = 'write_off'`)).toBe("forgive");
    } finally {
      setSwitch("give_up_open", true);
    }
  });

  test("Admin: both switches, and the usual 30 players", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Limit XI " + uid());
    const page = await as("admin");
    await page.goto("/admin/switches");
    const one = page.getByRole("switch", { name: "One team per captain or treasurer" });
    await expect(one).toHaveAttribute("aria-checked", "false");
    try {
      await one.click();
      await expect(one).toHaveAttribute("aria-checked", "true");
      await expect(page.getByRole("switch", { name: "Captains can give up on dues" })).toHaveAttribute("aria-checked", "true");
    } finally {
      setSwitch("one_team_only", false);
    }
    await page.goto("/admin/activity");
    await expect(page.getByText("Admin switched on the one-team rule for captains and treasurers").first()).toBeVisible();
    await page.goto(`/admin/teams?team=${team}&filter=all`);
    await openFold(page, "Set Player Limit");
    await expect(page.locator(`#t-${team}`).getByText(/Usually 30\./)).toBeVisible();
  });
});
