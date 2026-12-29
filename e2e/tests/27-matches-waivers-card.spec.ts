import { expect, makeTeam, openMore, openTab, PEOPLE, rpc, sqlValue, test, uid } from "./helpers";

// W3 (owner, 6–8 Dec 2026): players see only matches they played, waivers show everywhere they should,
// no Waive before a cost, and tapping a name opens the player's Profile card.
const profileId = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);

test.describe("Matches, waivers and the player card", () => {
  test("a waived player finds his match; players see only their matches; cards on tap", async ({ as }) => {
    const tag = uid();
    const { team } = await makeTeam("amandeep", "Card XI " + tag, [
      { name: PEOPLE.rahul.name, phone: PEOPLE.rahul.phone },
      { name: PEOPLE.kabir.name, phone: PEOPLE.kabir.phone },
    ]);
    const [cap, rahul, kabir] = [profileId(PEOPLE.amandeep.auth), profileId(PEOPLE.rahul.auth), profileId(PEOPLE.kabir.auth)];
    const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const played = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Waivers " + tag, p_venue: "Test Ground", p_players: [cap, rahul, kabir] });
    await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Without Rahul " + tag, p_venue: "Test Ground", p_players: [cap, kabir] });

    // No costs yet: nothing to waive.
    const captain = await as("amandeep");
    await captain.goto(`/matches/${played}`);
    await expect(captain.getByRole("link", { name: /Add cost/ }).first()).toBeVisible();
    await openTab(captain, "Shares");
    await expect(captain.getByTestId("who-owes")).toBeVisible();
    await expect(captain.getByRole("button", { name: "Waive match fee", exact: true })).toHaveCount(0);

    // A cost with Rahul waived and Kabir reduced: the amount card counts both.
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: played, p_amount_paise: 90000, p_category: "ground", p_description: null, p_paid_by: cap, p_split_type: "all",
      p_sharers: [{ player_id: rahul, adjustment: "waived", reason: "Birthday" }, { player_id: kabir, adjustment: "fixed", fixed_paise: 20000, reason: "Student / not earning" }] });
    await captain.reload();
    await expect(captain.getByText("1 waived | 1 reduced")).toBeVisible();
    // W4: amounts taken off (vs what the others pay), "Ground Fee", two-line cost card, short Match ID.
    await expect(captain.getByText("Waived (Ground Fee): Birthday", { exact: true })).toBeVisible();
    await expect(captain.getByText("Reduced ₹250 (Ground Fee): Student / not earning", { exact: true })).toBeVisible();
    await openTab(captain, "Costs");
    await expect(captain.getByText(/^Shared among 2 of 3$/)).toBeVisible();
    await expect(captain.getByText(/^Match ID : M-[2-9A-HJ-NP-Z]{6}$/)).toBeVisible();
    await expect(captain.getByText(/Collected .* so far/)).toHaveCount(0);
    await openTab(captain, "Shares");
    await expect(captain.getByRole("button", { name: "Waive match fee", exact: true }).first()).toBeVisible();

    // Tap a name on the match page: his card, nothing private.
    await captain.getByRole("button", { name: PEOPLE.kabir.name, exact: true }).click();
    const card = captain.locator("dialog[open]").getByTestId("player-card");
    await expect(card.getByText(PEOPLE.kabir.name)).toBeVisible();
    await expect(card.getByText(/ Form$|^New$/)).toBeVisible();
    await expect(card).not.toContainText(/0005|@|•/);
    await card.getByRole("button", { name: "Close" }).click();
    await expect(captain.locator("dialog[open]")).toHaveCount(0);
    await rpc("amandeep", "finalize_match", { p_match: played });

    // The match log: captain sees who did what, in plain words.
    await captain.reload();
    const log = captain.getByTestId("match-log");
    await openMore(captain);
    await log.locator("summary").click();
    await expect(log).toContainText("finalized the match");
    await expect(log).toContainText("waived Rahul Sharma's Ground Fee: Birthday");
    await expect(log).toContainText("added Ground Fee ₹900, paid by Amandeep Singh");

    // Rahul (waived): only his match, tagged Waived; Home and Payments show the waiver with its reason.
    const r = await as("rahul");
    await r.goto(`/teams/${team}`);
    await expect(r.getByText("Waivers " + tag)).toBeVisible();
    await expect(r.getByText("Without Rahul " + tag)).toHaveCount(0);
    await expect(r.getByRole("listitem").filter({ hasText: "Waivers " + tag }).getByRole("button", { name: "Waived", exact: true })).toBeVisible();
    await r.goto(`/matches/${played}`);
    await expect(r.getByTestId("match-log")).toHaveCount(0);
    await r.goto("/dashboard");
    await expect(r.getByText(/fee waived: Birthday/).first()).toBeVisible();
    // "See all" opens the Activity page with the full history.
    await r.getByRole("link", { name: "See all" }).click();
    await expect(r).toHaveURL(/\/activity$/);
    await expect(r.getByText(/fee waived: Birthday/).first()).toBeVisible();
    await r.goto("/payments");
    const row = r.getByTestId("waiver-row").filter({ hasText: "Waivers " + tag });
    await expect(row).toContainText("Fee waived");
    await expect(row).toContainText("Reason: Birthday");
    await expect(row).not.toContainText("₹");  // waived: which fee, no amount
    // Teams list: the team's status, not "Settled".
    await r.goto("/teams");
    await expect(r.getByRole("link", { name: new RegExp("Card XI " + tag) }).getByText("Active", { exact: true })).toBeVisible();

    // In the squad, a player taps a teammate's name for his card.
    await r.goto(`/teams/${team}/players`);
    await r.getByRole("button", { name: PEOPLE.amandeep.name, exact: true }).click();
    await expect(r.locator("dialog[open]").getByTestId("player-card").getByText(PEOPLE.amandeep.name)).toBeVisible();

    // Someone outside the team can't load a card.
    await expect(rpc("olivia", "player_card", { p_team: team, p_player: kabir })).rejects.toThrow(/not in this team/);
  });
});
