import { confirm, expect, makeTeam, newPerson, openTab, PEOPLE, press, rpc, sql, sqlValue, test, uid, fits } from "./helpers";

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);

test.describe("Former players", () => {
  test("give up on a leaver's debt; he comes back and is on hold until the captain marks it paid", async ({ as }) => {
    const tag = uid();
    const runner = newPerson("Runner " + tag);
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${runner.auth}'`);
    const { team, ids } = await makeTeam("kabir", "Hold XI " + tag, [{ name: "Runner " + tag, phone: runner.phone }]);
    const me = pid(PEOPLE.kabir.auth);
    const m = await rpc<string>("kabir", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Rain XI", p_venue: "Test Ground", p_players: [me, ids["Runner " + tag]],
    });
    await rpc("kabir", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: m });
    expect(await rpc(runner, "request_account_deletion")).toBe("pending");

    // The captain gives up on the ₹300.
    const cap = await as("kabir");
    await cap.goto(`/teams/${team}/players`);
    await cap.getByRole("radio", { name: /^Give up/ }).check();
    // Who covers it: only Kabir also played, so he's the one option besides sharing with the team.
    await expect(cap.getByLabel(/Who covers the ₹300/).locator("option")).toHaveText(["Share with the team", "Kabir Mehta (me)"]);
    await cap.getByLabel(/Who covers the ₹300/).selectOption({ label: "Kabir Mehta (me)" });
    await cap.getByLabel("Reason for writing off").fill("Left without paying");
    await confirm(cap, "Write off", "Write off");
    await expect.poll(() => sqlValue(`select count(*) from auth.users where id = '${runner.auth}'`)).toBe("0");
    expect(sqlValue(`select write_off_kind || '/' || covered_by from payments where team_id = '${team}' and method = 'write_off'`)).toBe("give_up/player");
    expect(sqlValue(`select description from expenses where team_id = '${team}' and cover_for is not null`)).toBe(`Covers Runner ${tag}'s written-off share`);
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "History");
    await expect(cap.getByText("Given up", { exact: true }).first()).toBeVisible();

    // Same number signs up again (30 days later: deleted numbers are held until then): history back, but on hold.
    sql(`update held_numbers set until = now() - interval '1 second' where fingerprint = phone_fingerprint('${runner.phone}')`);
    const back = { auth: crypto.randomUUID(), phone: runner.phone };
    sql(`insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values ('${back.auth}', '${runner.phone}', now(), '{"full_name":"Runner Again"}')`);
    const page = await as(back);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/on-hold$/);
    await expect(page.getByText("₹300")).toBeVisible();
    await expect(page.getByText(`Hold XI ${tag}`, { exact: false }).first()).toBeVisible();
    await fits(page, "on-hold");
    await expect(rpc(back, "create_team", { p_name: "Sneaky XI" })).rejects.toThrow(/on hold/);

    // The captain marks it paid in cash: the hold lifts.
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "History");
    await press(cap, "Mark paid in cash");
    await expect(cap.getByText("Paid later").first()).toBeVisible();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/welcome$/);
  });

  test("forgive: the debt is let off, shown as Forgiven, with no hold", async ({ as }) => {
    const tag = uid();
    const kind = newPerson("Kind " + tag);
    const { team, ids } = await makeTeam("kabir", "Kind XI " + tag, [{ name: "Kind " + tag, phone: kind.phone }]);
    const me = pid(PEOPLE.kabir.auth);
    const m = await rpc<string>("kabir", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Sun XI", p_venue: "Test Ground", p_players: [me, ids["Kind " + tag]],
    });
    await rpc("kabir", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: m });
    await rpc("kabir", "write_off_dues", { p_team: team, p_player: ids["Kind " + tag], p_reason: "Birthday", p_kind: "forgive" });
    expect(sqlValue(`select on_hold_until is null and coalesce(dues_count, 0) = 0 from profiles where id = '${ids["Kind " + tag]}'`)).toBe("t");
    const cap = await as("kabir");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "History");
    await expect(cap.getByText("Forgiven", { exact: true }).first()).toBeVisible();
    await expect(cap.getByRole("button", { name: "Mark paid in cash" })).toHaveCount(0);
  });
});
