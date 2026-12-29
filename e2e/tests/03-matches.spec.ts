import type { Page } from "@playwright/test";
import { confirm, expect, makeTeam, newPerson, openFold, openMore, openTab, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

const profileId = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
/** Each player's total share of a match, in rupees. */
function shares(match: string): Record<string, number> {
  const rows = sql(`select p.full_name, sum(s.amount_paise) from expense_shares s join expenses e on e.id = s.expense_id
    join profiles p on p.id = s.player_id where e.match_id = '${match}' group by 1`);
  return Object.fromEntries(rows.split("\n").filter(Boolean).map((r) => { const [n, v] = r.split("\t"); return [n, Number(v) / 100]; }));
}
const billTotal = (match: string) => Number(sqlValue(`select coalesce(sum(amount_paise),0) from expenses where match_id = '${match}'`)) / 100;

async function addCost(page: Page, matchUrl: string, o: { amount: string; category: string; paidBy?: string; split: "Everyone" | "Some players" | "One player"; leaveOut?: string[]; only?: string }) {
  await page.goto(matchUrl);
  await page.getByRole("link", { name: /Add cost/ }).click();
  await expect(page).toHaveURL(/\/expenses\/new/);
  await page.getByLabel("Amount").fill(o.amount);
  await page.getByRole("button", { name: o.category, exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  if (o.paidBy) await page.getByLabel("Who paid for it?").selectOption({ label: o.paidBy });
  await page.getByRole("button", { name: o.split, exact: true }).click();
  for (const n of o.leaveOut ?? []) await page.getByLabel(`Include ${n}`).uncheck();
  if (o.only) await page.getByLabel(`Include ${o.only}`).check();
  await page.getByRole("button", { name: /^Add ₹/ }).click();
  await expect(page).toHaveURL(new RegExp(`${matchUrl}$`), { timeout: 15_000 });
}

test.describe("Matches and costs", () => {
  test("captain not playing: the cost asks who paid, that player is credited, and captain and treasurer still see the match", async ({ as }) => {
    const [cap, tre, ravi, neha] = ["Cap", "Tre", "Ravi", "Neha"].map((n) => newPerson(`${n} ${uid()}`));
    for (const p of [cap, tre, ravi, neha]) sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${p.auth}'`);
    const { team } = await makeTeam(cap, "Bench XI " + uid(), [tre, ravi, neha]);
    await rpc(tre, "update_my_profile", { p_full_name: tre.name, p_upi_id: "bench.tre@okaxis" });
    await rpc(cap, "set_treasurer", { p_team: team, p_player: profileId(tre.auth) });
    const match = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Sitters", p_venue: "Test Ground", p_players: [profileId(ravi.auth), profileId(neha.auth)] });

    const page = await as(cap);
    await page.goto(`/matches/${match}/expenses/new`);
    await page.getByLabel("Amount").fill("300");
    await page.getByRole("button", { name: "Ground Fee", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const who = page.getByLabel("Who paid for it?");
    await expect(who).toHaveValue(""); // it used to show the first player and save the captain (owner, 29 Dec 2026)
    await expect(who.locator("option")).toHaveText(["Choose who paid", neha.name, ravi.name, `${cap.name} (captain, not playing)`, `${tre.name} (treasurer, not playing)`]);
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    await expect(page.getByText("Choose who paid for it.")).toBeVisible();
    await who.selectOption({ label: neha.name });
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    await expect(page).toHaveURL(new RegExp(`/matches/${match}$`), { timeout: 15_000 });
    await expect(page.getByRole("link", { name: `Paid by ${neha.name}` })).toBeVisible();
    expect(sqlValue(`select paid_by from expenses where match_id = '${match}'`)).toBe(profileId(neha.auth));

    // Changing the cost shows the player saved on it.
    await page.goto(`/matches/${match}/expenses/${sqlValue(`select id from expenses where match_id = '${match}'`)}`);
    await expect(page.locator("#paidBy")).toHaveValue(profileId(neha.auth));

    await rpc(cap, "finalize_match", { p_match: match });
    expect(shares(match)).toEqual({ [ravi.name]: 150, [neha.name]: 150 });
    // The captain collects Ravi's 150 and pays Neha back her 150; he owes nothing himself.
    const owed = await rpc<{ player_id: string; owed_paise: number }[]>(cap, "players_owed", { p_team: team });
    expect(owed.map((o) => [o.player_id, Number(o.owed_paise)])).toEqual([[profileId(neha.auth), 15000]]);
    // On the payer's own screen the cost speaks to her (owner, 29 Dec 2026); everyone else reads her name.
    for (const [reader, by, text] of [[neha, "Paid by you", "You paid ₹300 for it, so the team pays you back."],
      [ravi, `Paid by ${neha.name}`, `${neha.name} paid ₹300 for it, so the team pays him back.`]] as const) {
      const p = await as(reader);
      await p.goto(`/matches/${match}`);
      await openTab(p, "Cost Split");
      const cost = p.getByTestId("split-explained");
      await expect(cost).toContainText(by);
      await cost.getByText("Ground Fee", { exact: true }).click();
      await expect(cost.getByText(text)).toBeVisible();
      await expect(cost).toContainText(`${reader.name} (You)`);
    }
    for (const manager of [cap, tre]) {
      const p = await as(manager);
      await p.goto(`/teams/${team}`);
      await expect(p.getByText(/Sitters/).first()).toBeVisible();
      await p.goto("/dashboard");
      await expect(p.getByText(/Sitters/).first()).toBeVisible();
      await p.goto(`/matches/${match}`);
      await expect(p.getByRole("heading", { name: /Sitters/ })).toBeVisible();
    }
  });

  test("full match: who played, every split, reduced fee, waiver, rounding, finalize, lock, reopen", async ({ as }) => {
    const tag = uid();
    const { team } = await makeTeam("amandeep", "Match Test " + tag, [
      { name: "Rahul Sharma", phone: PEOPLE.rahul.phone },
      { name: "Pawan Rao", phone: "98330" + String(Date.now()).slice(-5) },
      { name: "Bench Warmer", phone: "98331" + String(Date.now()).slice(-5) },
    ]);
    const page = await as("amandeep");

    // New match: "Who Played?" is round faces, four in a row (Under Lights group 6; one row per player before).
    await page.goto(`/teams/${team}/matches/new`);
    await page.getByLabel("Opponent").fill("Rivals " + tag);
    await page.getByLabel("Ground").fill("Sector 21 ground");
    const rows = page.locator("label").filter({ has: page.locator('input[name="players"]') });
    await expect(rows).toHaveCount(4);
    const boxes = await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ top: Math.round(b.top), width: b.width })));
    expect(new Set(boxes.map((b) => b.top)).size, "four in a row").toBe(1);
    expect(Math.min(...boxes.map((b) => b.width)), "easy to tap").toBeGreaterThan(64);
    await page.getByRole("button", { name: "Clear all" }).click();
    await page.getByRole("button", { name: "Select all" }).click();
    await rows.filter({ hasText: "Bench Warmer" }).click(); // didn't play
    await press(page, "Create match");
    await expect(page).toHaveURL(/\/matches\/[0-9a-f-]+$/);
    const matchUrl = new URL(page.url()).pathname;
    const match = matchUrl.split("/").pop()!;
    expect(sqlValue(`select count(*) from match_participants where match_id = '${match}'`)).toBe("3");

    // The Draft ⓘ opens on top of the page, not behind it.
    await page.getByRole("button", { name: "What is each match state?" }).click();
    const tip = page.getByRole("note").filter({ hasText: /costs are still being added.* This match/ });
    await expect(tip).toBeVisible();
    const b = (await tip.boundingBox())!;
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[role=note]"), [b.x + b.width / 2, b.y + b.height - 6])).toBe(true);
    await page.keyboard.press("Escape");

    // ₹1,000 ground for everyone: 333 + 333 + 334, the extra rupee goes to the captain.
    await addCost(page, matchUrl, { amount: "1000", category: "Ground Fee", split: "Everyone" });
    expect(shares(match)).toEqual({ "Amandeep Singh": 334, "Rahul Sharma": 333, "Pawan Rao": 333 });

    // ₹300 food for two (Pawan didn't eat), paid by Rahul.
    await addCost(page, matchUrl, { amount: "300", category: "Food", paidBy: "Rahul Sharma", split: "Some players", leaveOut: ["Pawan Rao"] });
    // ₹60 drink for Rahul only.
    await addCost(page, matchUrl, { amount: "60", category: "Drinks", split: "One player", only: "Rahul Sharma" });
    expect(shares(match)).toEqual({ "Amandeep Singh": 484, "Rahul Sharma": 543, "Pawan Rao": 333 });

    // Reduce Pawan's ground fee to ₹200: the other two split the rest.
    await page.goto(matchUrl);
    await page.getByRole("link", { name: /Ground/ }).first().click();
    await openFold(page, "Each Player's Share");
    await page.getByLabel("Fee for Pawan Rao").selectOption("fixed");
    await page.getByLabel("What Pawan Rao pays").fill("200");
    // A reason is required: a junk one is refused, a quick pick works.
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Pawan Rao: Pick or type a reason.")).toBeVisible();
    await page.getByLabel("Reason for Pawan Rao", { exact: true }).selectOption("Something else…");
    await page.getByLabel("Reason for Pawan Rao (typed)").fill("na");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/^Pawan Rao: Write a real reason/)).toBeVisible();
    await page.getByLabel("Reason for Pawan Rao", { exact: true }).selectOption("Student / not earning");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`${matchUrl}$`), { timeout: 15_000 });
    expect(shares(match)).toEqual({ "Amandeep Singh": 550, "Rahul Sharma": 610, "Pawan Rao": 200 });
    await openTab(page, "Shares");
    await expect(page.getByText(/^Reduced ₹133\.33 \(Ground Fee\): Student \/ not earning$/)).toBeVisible();

    // Waive Rahul's match fee (Player of the match): his ground fee goes; his food and his own drink still count.
    const rahulRow = page.locator("li").filter({ hasText: "Rahul Sharma" });
    await rahulRow.getByRole("button", { name: "Waive match fee", exact: true }).click();
    await expect(rahulRow.getByTestId("waive-effect")).toHaveText("Waives ₹400 (Ground Fee). Food, drinks and one-player costs still count.");
    await rahulRow.getByRole("button", { name: "Waive match fee", exact: true }).click();
    await expect(rahulRow.getByText("Pick or type a reason.")).toBeVisible();
    await rahulRow.getByLabel("Why waive Rahul Sharma", { exact: true }).selectOption("Player of the match");
    await rahulRow.getByRole("button", { name: "Waive match fee", exact: true }).click();
    await expect(rahulRow.getByText("Waived: Player of the match")).toBeVisible();
    const s = shares(match);
    expect(s["Rahul Sharma"]).toBe(210); // ₹150 food + ₹60 drink
    expect(Object.values(s).reduce((a, b) => a + b, 0), "shares add up to the bills").toBe(billTotal(match));
    // Undo, with an optional reason: shown as "Waiver removed".
    await rahulRow.getByRole("button", { name: "Undo waiver" }).click();
    await rahulRow.getByLabel("Why remove Rahul Sharma's waiver", { exact: true }).selectOption("Waived by mistake");
    await rahulRow.getByRole("button", { name: "Remove waiver" }).click();
    await expect(rahulRow.getByText("Waiver removed: Waived by mistake")).toBeVisible();
    await expect(rahulRow.getByText(/^Waived/)).toHaveCount(0);
    await page.waitForLoadState("networkidle"); // let the background refresh land, as a person would
    // Waive again with a typed reason.
    await rahulRow.getByRole("button", { name: "Waive match fee", exact: true }).click();
    await rahulRow.getByLabel("Why waive Rahul Sharma", { exact: true }).selectOption("Something else…");
    await rahulRow.getByLabel("Why waive Rahul Sharma (typed)").fill("Took five wickets");
    await rahulRow.getByRole("button", { name: "Waive match fee", exact: true }).click();
    await expect(rahulRow.getByText("Waived: Took five wickets")).toBeVisible();

    // Finalize: dues go live and the match locks.
    await confirm(page, "Slide to Share Dues", "Finalize");
    await expect(page).toHaveURL(/finalized=1/);
    await expect(page.getByText("Finalized", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Add cost/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Edit Match Details" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Waive match fee", exact: true })).toHaveCount(0);
    // How the split works: every cost explained by name, with the reason and the sum.
    await openTab(page, "Cost Split");
    const explained = page.getByTestId("split-explained");
    await explained.getByText("Ground Fee", { exact: true }).click();
    await expect(explained).toContainText("Shared by everyone who played.");
    await expect(explained).toContainText("Reduced to ₹200: Student / not earning");
    await expect(explained).toContainText("Match fee waived: Took five wickets");
    await expect(explained).toContainText("₹1,000 less ₹200 in reduced fees leaves ₹800 for 1 player (1 waived): You pay all of it.");
    await expect(page.getByTestId("my-sum")).toHaveText("Your share ₹950 − paid upfront ₹1,060 = you keep ₹110 from what players pay.");
    await page.getByRole("link", { name: "Understand the Split Better" }).click();
    await expect(page).toHaveURL(/\/split$/);
    await expect(page.getByTestId("split-table").getByRole("row", { name: /^Total/ })).toBeVisible();
    await expect(page.getByTestId("split-table-payback")).toHaveCount(0); // he collects, so no "will pay you" line
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Cost Split" }), "back on the tab he left").toHaveAttribute("aria-selected", "true");
    await openTab(page, "Who Owes");
    await expect(page.getByTestId("owes-" + profileId(PEOPLE.amandeep.auth)).getByTestId("net-line")).toHaveText("₹950 share − ₹1,060 paid upfront = you keep ₹110 from what players pay");
    // One WhatsApp message for the group: only those who still owe for this match.
    const remind = page.getByRole("link", { name: /^Remind \d unpaid/ });
    await expect(remind).toBeVisible();
    const text = decodeURIComponent((await remind.getAttribute("href"))!.split("text=")[1]);
    expect(text).toContain("Still to pay:");
    expect(text).toContain("Pawan Rao: ₹");
    expect(text).not.toContain("Amandeep Singh: ₹"); // the collector never owes himself
    await expect(page.getByRole("link", { name: "Share dues on WhatsApp" })).toBeVisible();
    // Next match: the same players are ticked in one tap.
    await page.goto(`/teams/${team}/matches/new`);
    await expect(page.getByRole("button", { name: /Same as last match/i })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('input[name="players"]:checked')).toHaveCount(3);
    await page.getByRole("button", { name: "Select all" }).click();
    await page.getByRole("button", { name: /Same as last match/i }).click();
    await expect(page.locator('input[name="players"]:checked')).toHaveCount(3);
    await page.goto(matchUrl);
    const firstFinal = sqlValue(`select finalized_at from matches where id = '${match}'`);
    // Typing an editor link directly doesn't get round the lock.
    await page.goto(`${matchUrl}/expenses/new`);
    await expect(page).toHaveURL(new RegExp(`${matchUrl}$`));
    await page.goto(`${matchUrl}/edit`);
    await expect(page).toHaveURL(new RegExp(`${matchUrl}$`));

    // Reopen to fix something, then finalize again: the original time is kept.
    await openTab(page, "Adjust");
    await confirm(page, "Reopen to Make Changes", "Reopen");
    await expect(page.getByRole("link", { name: /Add cost/ })).toBeVisible();
    await confirm(page, "Slide to Share Dues", "Finalize");
    await expect(page.getByText("Finalized", { exact: true })).toBeVisible();
    expect(sqlValue(`select finalized_at from matches where id = '${match}'`)).toBe(firstFinal);
  });

  test("add cost: rounding goes to the captain, share options only on Everyone, summary line, tab follows the category, tip", async ({ as }) => {
    const tag = uid();
    const { team } = await makeTeam("amandeep", "Split Test " + tag, [
      { name: "Rahul Sharma", phone: PEOPLE.rahul.phone },
      { name: "Pawan Rao", phone: "98332" + String(Date.now()).slice(-5) },
    ]);
    const ids = sql(`select player_id from team_members where team_id = '${team}'`).split("\n").filter(Boolean);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-02", p_opponent: "Round FC", p_venue: "Test Ground", p_players: ids });
    const page = await as("amandeep");
    await page.goto(`/matches/${m}/expenses/new`);
    const summary = page.getByTestId("split-summary");

    // Nothing is picked for a new cost; Ground Fee is split between everyone. The line under the tabs says what will happen.
    await page.getByLabel("Amount").fill("11");
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Ground Fee", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(summary).toHaveText("Ground Fee | ₹11 split between 3 players");
    // Picking Food moves to Some players, where there are no share options; Balls moves back to Everyone.
    await page.getByRole("button", { name: "Food", exact: true }).click();
    await expect(page.getByRole("button", { name: "Some players", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Fee for Pawan Rao")).toHaveCount(0);
    await page.getByLabel("Include Pawan Rao").uncheck();
    await expect(summary).toHaveText("Food | ₹11 split between 2 players");
    await page.getByRole("button", { name: "One player", exact: true }).click();
    await page.getByLabel("Include Rahul Sharma").check();
    await expect(summary).toHaveText("Food | ₹11 charged to Rahul Sharma");
    // Rahul paying for his own: nothing to split, so it can't be added.
    await page.getByLabel("Who paid for it?").selectOption({ label: "Rahul Sharma" });
    await expect(page.getByTestId("self-paid")).toHaveText("Rahul Sharma paid for it himself, so there's nothing to split. No need to add it.");
    await page.getByLabel("Who paid for it?").selectOption({ label: "Amandeep Singh" });
    await expect(page.getByTestId("self-paid")).toHaveCount(0);
    await expect(page.getByLabel("Fee for Rahul Sharma")).toHaveCount(0);
    // Once the tab is picked by hand, the category no longer moves it.
    await page.getByRole("button", { name: "Balls", exact: true }).click();
    await expect(page.getByRole("button", { name: "One player", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Everyone", exact: true }).click();

    // The ⓘ explains the tabs and where the extra rupee goes.
    await page.getByRole("button", { name: "What is splitting?" }).click();
    const tip = page.getByRole("note").filter({ hasText: "Some players:" });
    await expect(tip).toContainText("the extra rupees go out ₹1 each, to the captain first");
    await page.keyboard.press("Escape");
    await expect(tip).toHaveCount(0);

    // ₹11, Pawan reduced to ₹2: ₹9 left for two, so Rahul ₹4 and the captain ₹5 (never less than the others).
    await openFold(page, "Each Player's Share");
    await page.getByLabel("Fee for Pawan Rao").selectOption("fixed");
    await page.getByLabel("What Pawan Rao pays").fill("2");
    await page.getByLabel("Reason for Pawan Rao", { exact: true }).selectOption("Student / not earning");
    await expect(summary).toHaveText("Balls | ₹11 split between 3 players (1 reduced)");
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    await expect(page).toHaveURL(new RegExp(`/matches/${m}$`), { timeout: 15_000 });
    expect(shares(m)).toEqual({ "Amandeep Singh": 5, "Rahul Sharma": 4, "Pawan Rao": 2 });

    // Leaving Everyone drops the reduction (and says so).
    await page.getByRole("link", { name: /Balls/ }).first().click();
    await page.getByRole("button", { name: "Some players", exact: true }).click();
    await expect(page.getByText("Reduced and waived fees only work on Everyone, so they were removed.")).toBeVisible();
    await expect(summary).toHaveText("Balls | ₹11 split between 3 players");

    // Leftover rupees go out ₹1 each, captain first, then A to Z (owner, 18 Dec 2026). ₹20.50 among 3: ₹6 each, ₹2.50 left.
    // The preview shows exactly what is saved.
    await page.getByRole("button", { name: "Everyone", exact: true }).click();
    await page.getByLabel("Amount").fill("20.50");
    for (const [who, pays] of [["Amandeep Singh", "₹7.50"], ["Pawan Rao", "₹7"], ["Rahul Sharma", "₹6"]]) {
      await expect(page.locator("li").filter({ hasText: who }).getByText(pays, { exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`/matches/${m}$`), { timeout: 15_000 });
    expect(shares(m)).toEqual({ "Amandeep Singh": 7.5, "Pawan Rao": 7, "Rahul Sharma": 6 });
  });

  test("owed money: the player is told who pays him back (team page, Home, match page, bell)", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Owed Test " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = profileId(PEOPLE.amandeep.auth), rahul = profileId(PEOPLE.rahul.auth);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-03", p_opponent: "Owed FC", p_venue: "Test Ground", p_players: [me, rahul] });
    // Rahul paid ₹600 for food both had: his share ₹300, so the team owes him ₹300; Amandeep (captain, no treasurer) collects.
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "food", p_description: null, p_paid_by: rahul, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });

    const page = await as("rahul");
    await page.goto(`/teams/${team}`);
    await expect(page.getByTestId("paid-back-note")).toContainText("Amandeep collects the team's money, so he'll pay you back once the others have paid.");
    await page.getByRole("link", { name: "How paying back works" }).click();
    await expect(page.locator("details#paid-back")).toHaveAttribute("open", "");
    await page.goto(`/matches/${m}`);
    await expect(page.getByTestId("my-sum")).toHaveText("You paid ₹600 upfrontTo get ₹300Paid upfront₹600 (Food)Your share₹300Still to pay back₹300Amandeep will pay you back");
    await openTab(page, "Squad");
    await expect(page.getByTestId("owes-" + rahul).getByTestId("pay-back-sign")).toHaveText("To get ₹300");
    await expect(page.getByTestId("owes-" + rahul).getByTestId("pay-back-details")).toHaveText("Paid upfront₹600 (Food)Your share₹300Still to pay back₹300Amandeep will pay you back");
    // Every player's split, on its own page: only this match's cost (Food); Rahul's row is his.
    await openTab(page, "Cost Split");
    await page.getByRole("link", { name: "Understand the Split Better" }).click();
    const table = page.getByTestId("split-table");
    await expect(table.getByRole("columnheader")).toHaveText(["Player", "Food", "Share", "Paid upfront", "Owes / owed"]);
    await expect(table.getByRole("row", { name: /Rahul Sharma \(You\)/ })).toContainText("₹300₹300₹600owed ₹300");
    await expect(table.getByRole("row", { name: /^Total/ })).toContainText("₹600₹600₹600");
    await expect(page.getByTestId("split-table-payback")).toHaveText("Amandeep will collect what you're owed (₹300) from the others, then pay you by UPI or cash.");
    await page.goto("/notifications");
    await expect(page.getByText("The team owes you ₹300").first()).toBeVisible();
    await page.goto("/dashboard");
    // One team owing him: "Amandeep will pay you back…"; several (other tests' teams): "Amandeep (Owed Test …)".
    await expect(page.getByText(/Amandeep (will pay you back once the others have paid\.|\(Owed Test)/).first()).toBeVisible();
  });

  test("a match can't be finalized without costs; a draft can be deleted", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Draft Test " + uid());
    const me = profileId(PEOPLE.amandeep.auth);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Empty FC", p_venue: "Test Ground", p_players: [me] });
    const page = await as("amandeep");
    await page.goto(`/matches/${m}`);
    await expect(page.getByRole("button", { name: "Add costs to finalize" })).toBeVisible();
    await confirm(page, "Add costs to finalize", "Finalize");
    await expect(page.locator("[role=alert]:not(#__next-route-announcer__)").first()).toContainText(/expense/i);
    // With the "Are you sure?" bar still open, nothing on the page may be hidden behind it.
    await openMore(page);
    await confirm(page, "Delete this draft match", "Delete");
    await expect(page).toHaveURL(new RegExp(`/teams/${team}$`));
    expect(sqlValue(`select count(*) from matches where id = '${m}'`)).toBe("0");
  });

  test("players see their own share, not the editing controls", async ({ as }) => {
    const m = sqlValue(`select m.id from matches m join teams t on t.id = m.team_id where t.name = 'Office XI' and m.opponent = 'Infosys'`);
    const page = await as("rahul");
    await page.goto(`/matches/${m}`);
    await expect(page.getByText("Your share", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Add cost|Edit/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Finalize|Reopen|Waive/ })).toHaveCount(0);
  });
});
