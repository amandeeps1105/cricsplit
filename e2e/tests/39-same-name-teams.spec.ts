import { expect, makeTeam, newPerson, rpc, sql, sqlValue, test, uid } from "./helpers";

/** W31 (20 Dec 2026): two of my teams with the same name each say who the captain is. Other teams don't. */
const idOf = (p: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${p.auth}'`);

/** A finalized match: the captain paid ₹600, shared by him and the player (₹300 each). */
async function owes(captain: { auth: string; phone: string }, team: string, player: string) {
  const cap = idOf(captain);
  const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const m = await rpc<string>(captain, "create_match", { p_team: team, p_match_date: day, p_opponent: "Lions", p_venue: "Test Ground", p_players: [cap, player] });
  await rpc(captain, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: cap, p_split_type: "all", p_sharers: [] });
  await rpc(captain, "finalize_match", { p_match: m });
}

test.describe("Teams with the same name", () => {
  test("Teams, Home, Payments and Pay say whose team it is", async ({ as }) => {
    const tag = uid();
    const [rohit, ajay, player] = [newPerson("Rohit " + tag), newPerson("Ajay " + tag), newPerson("Player " + tag)];
    for (const p of [rohit, ajay, player]) sql(`update profiles set history_consent_at = now() where auth_user_id = '${p.auth}'`);
    const a = await makeTeam(rohit, "Twin XI " + tag, [player]);
    const b = await makeTeam(ajay, "TWIN X.I. " + tag, [player]);
    const c = await makeTeam(ajay, "Single " + tag, [player]);
    const me = idOf(player);
    await owes(rohit, a.team, me);
    await owes(ajay, b.team, me);
    const page = await as(player);
    const main = page.locator("main");
    const line = (who: { name: string }) => main.getByTestId("same-name").filter({ hasText: `Captain ${who.name}` });

    await page.goto("/teams");
    await expect(main.locator(`a[href="/teams/${a.team}"]`)).toContainText(`Captain ${rohit.name}`);
    await expect(main.locator(`a[href="/teams/${b.team}"]`)).toContainText(`Captain ${ajay.name}`);
    await expect(main.locator(`a[href="/teams/${c.team}"]`)).not.toContainText(`Captain ${ajay.name}`);
    await expect(main.getByTestId("same-name")).toHaveCount(2);
    await page.screenshot({ path: "test-results/w31-teams.png", fullPage: true });

    await page.goto("/dashboard");
    await expect(main.locator(`a[href="/teams/${a.team}"]`).filter({ has: page.getByTestId("same-name") })).toContainText(`Captain ${rohit.name}`);
    await expect(main.getByText(`Twin XI ${tag} (Captain ${rohit.name})`)).toBeVisible();
    await page.screenshot({ path: "test-results/w31-home.png", fullPage: true });

    await page.goto("/payments");
    await expect(main.locator(`a[href="/teams/${a.team}/pay"]`)).toContainText(`Captain ${rohit.name}`);
    await expect(main.locator(`a[href="/teams/${b.team}/pay"]`)).toContainText(`Captain ${ajay.name}`);
    await page.screenshot({ path: "test-results/w31-payments.png", fullPage: true });
    await main.locator(`a[href="/teams/${a.team}/pay"]`).click();
    await page.waitForURL(`**/teams/${a.team}/pay`);
    await expect(page.locator("header").getByTestId("same-name")).toContainText(`Captain ${rohit.name}`);
    await page.screenshot({ path: "test-results/w31-pay.png" });

    // The receipt says which team's captain it went to.
    const claim = await rpc<string>(player, "claim_payment", { p_team: b.team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    expect(claim).toBeTruthy();
    await page.goto(`/teams/${b.team}/pay?sent=1`);
    await expect(main.locator("dl").first()).toContainText(new RegExp(`Captain\\s*${ajay.name}`));

    // A payment shows in the history with its captain; a team left behind still counts.
    await rpc(rohit, "record_payment", { p_team: a.team, p_player: me, p_amount_paise: 30000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString() });
    await rpc(rohit, "remove_player", { p_team: a.team, p_player: me });
    await page.goto("/payments");
    await expect(line(rohit)).toHaveCount(1);
    await expect(page.getByRole("listitem").filter({ has: page.getByText(`Captain ${rohit.name}`) })).toContainText("₹300");
  });

  test("my own team says so, New match asks with it, and a captain of both gets team IDs", async ({ as }) => {
    const tag = uid();
    const cap = newPerson("Both " + tag);
    const other = newPerson("Other " + tag);
    for (const p of [cap, other]) sql(`update profiles set history_consent_at = now() where auth_user_id = '${p.auth}'`);
    const mine = await makeTeam(cap, "Pair XI " + tag);
    await makeTeam(other, "Pair XI " + tag, [cap]);
    const page = await as(cap);
    await page.goto("/teams");
    await expect(page.locator("main").getByTestId("same-name")).toHaveText([/Captain: you|Captain Other/, /Captain: you|Captain Other/]);

    const second = await makeTeam(cap, "Pair X.I. " + tag);
    const ids = [mine.team, second.team].map((t) => sqlValue(`select short_id from teams where id = '${t}'`));
    await page.goto("/new");
    for (const id of ids) await expect(page.locator("main").getByText(`Captain: you · ${id}`)).toBeVisible();
  });
});
