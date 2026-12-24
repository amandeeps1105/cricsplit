import { expect, makeTeam, newPerson, openTab, PEOPLE, rpc, sqlValue, test, uid } from "./helpers";

/**
 * Dues by match (owner, 11 Dec 2026): with two or more matches being collected, the captain picks a
 * match on the Dues tab and sees only that match's dues; the pay-back card says which match it's for.
 */
test.describe("Dues by match", () => {
  test("pick a match on the Dues tab; the pay-back card names its match", async ({ as }) => {
    const sam = newPerson(`Sam Bymatch ${uid()}`);
    const { team, ids } = await makeTeam("amandeep", "By Match " + uid(), [
      { name: "Rahul Sharma", phone: PEOPLE.rahul.phone }, { name: sam.name, phone: sam.phone },
    ]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const players = [me, ids["Rahul Sharma"], ids[sam.name]];
    const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    // Older match: the captain paid ₹900 (₹300 each). Newer: Rahul paid ₹600 (₹200 each): ₹400 over his share there,
    // less the ₹300 he owed for the older match, so the team owes him ₹100, for the newer match.
    const older = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day(7), p_opponent: "Older XI", p_venue: "Test Ground", p_players: players });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: older, p_amount_paise: 90000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: older });
    const newer = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day(1), p_opponent: "Newer XI", p_venue: "Test Ground", p_players: players });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: newer, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: ids["Rahul Sharma"], p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: newer });

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}#dues`);
    const chips = cap.getByRole("navigation", { name: "Dues for which match" });
    await expect(chips.getByRole("link")).toHaveText(["All matches", /^vs Newer XI, /, /^vs Older XI, /]);
    await chips.getByRole("link", { name: /^vs Older XI/ }).click();
    await expect(cap).toHaveURL(new RegExp(`dues=${older}#dues$`));
    const list = cap.getByTestId("match-dues");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list).toContainText(sam.name);
    await expect(list).toContainText("₹300");
    await expect(cap.getByTestId("match-dues-summary")).toContainText("of ₹600 collected · 1 still to pay");
    await chips.getByRole("link", { name: /^vs Newer XI/ }).click();
    await expect(cap.getByTestId("match-dues")).toContainText("Team owes them for this match");
    await expect(cap.getByTestId("match-dues")).toContainText("₹100");
    await chips.getByRole("link", { name: "All matches" }).click();
    await expect(cap.getByTestId("match-dues")).toHaveCount(0);

    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Pay Back");
    await expect(cap.getByTestId("payback-for").first()).toHaveText(/^For vs Newer XI, \d+ \w+$/);
  });
});
