import { expect, makeTeam, openTab, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

/** A finalized match (₹1,200 ground, Kabir + Rahul + Neha), optionally made old enough to be archived. */
async function setup(archived = true) {
  const { team, ids } = await makeTeam("kabir", "Adjust " + uid(), [
    { name: PEOPLE.rahul.name, phone: PEOPLE.rahul.phone }, { name: PEOPLE.neha.name, phone: PEOPLE.neha.phone },
  ]);
  const kabir = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.kabir.auth}'`);
  const rahul = ids[PEOPLE.rahul.name];
  const neha = ids[PEOPLE.neha.name];
  const match = await rpc<string>("kabir", "create_match", { p_team: team, p_match_date: new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10),
    p_opponent: "Old Rivals", p_venue: "Test Ground", p_players: [kabir, rahul, neha] });
  await rpc("kabir", "save_expense", { p_expense: null, p_match: match, p_amount_paise: 120000, p_category: "ground", p_description: null, p_paid_by: kabir, p_split_type: "all", p_sharers: [] });
  await rpc("kabir", "finalize_match", { p_match: match });
  if (archived) sql(`update matches set first_finalized_at = now() - interval '20 days', finalized_at = now() - interval '20 days', archived_at = now() where id = '${match}'`);
  const owes = (pid: string) => Number(sqlValue(`select balance_paise from balances_for('${team}', '${pid}')`));
  return { team, match, kabir, rahul, neha, owes };
}

test.describe("Archived matches and adjustments", () => {
  test("captain adds an extra cost and a refund; a mistake is taken back; players are told", async ({ as }) => {
    const { match, rahul, owes } = await setup();
    const cap = await as("kabir");
    await cap.goto(`/matches/${match}`);
    // Locked after 14 days, but players still owe: not "Archived" yet.
    await expect(cap.getByText("Match Locked · Collecting", { exact: true })).toBeVisible();
    await expect(cap.getByText("Archived", { exact: true })).toHaveCount(0);
    await openTab(cap, "Adjust");
    await expect(cap.getByRole("button", { name: "Reopen to Make Changes" })).toHaveCount(0);

    await cap.getByRole("button", { name: "Add adjustment" }).click();
    await cap.getByLabel("Amount (₹)").fill("300");
    await cap.getByLabel("Reason (players see this)").fill("Balls, forgot to add");
    await press(cap, "Add extra cost");
    const list = cap.getByRole("list", { name: "Adjustments" });
    await expect(list).toContainText("Balls, forgot to add");
    expect(owes(rahul)).toBe(40000 + 10000);
    await expect.poll(() => sqlValue(`select count(*) from message_log where template = 'amount_changed' and match_id = '${match}'`)).toBe("2");

    // A refund: ₹600 back, ₹200 each.
    await cap.getByRole("button", { name: "Add adjustment" }).click();
    await cap.locator("label").filter({ hasText: "Money given back to the team" }).click();
    await cap.getByLabel("Amount (₹)").fill("600");
    await cap.getByLabel("Reason (players see this)").fill("Ground refund");
    await press(cap, "Add refund");
    await expect(list).toContainText("Ground refund");
    expect(owes(rahul)).toBe(50000 - 20000);

    // The refund was a mistake: taken back with a linked correction.
    const refundRow = list.locator("li").filter({ hasText: "Ground refund" }).first();
    await refundRow.getByRole("button", { name: "This was a mistake" }).click();
    await refundRow.getByLabel("What was wrong? (players see this)").fill("Refund was for another match");
    await refundRow.getByRole("button", { name: "Take it back" }).click();
    await expect(list.getByText("Taken back")).toBeVisible();
    await expect(list).toContainText("Correction: Refund was for another match");
    expect(owes(rahul)).toBe(50000);
  });

  test("a big extra cost: typo check, 48 hours, a player questions it, the captain cancels it", async ({ as }) => {
    const { match, rahul, owes } = await setup();
    const cap = await as("kabir");
    await cap.goto(`/matches/${match}`);
    await openTab(cap, "Adjust");
    await cap.getByRole("button", { name: "Add adjustment" }).click();
    await cap.getByLabel("Amount (₹)").fill("5000");
    await expect(cap.getByText(/players get 48 hours to question it/)).toBeVisible();
    await cap.getByLabel("Reason (players see this)").fill("New kit for the team");
    await cap.getByRole("button", { name: "Add extra cost" }).click();
    await expect(cap.getByText("Each of 3 players will pay about ₹1,667 more. That's more than the whole match cost (₹1,200). Is this right?")).toBeVisible();
    await press(cap, "Yes, add it");
    const list = cap.getByRole("list", { name: "Adjustments" });
    await expect(list.getByText(/Pending, counts from/)).toBeVisible();
    expect(owes(rahul)).toBe(40000); // not owed while it waits

    // Rahul questions it: it pauses; he sees only his own part.
    const player = await as("rahul");
    await player.goto(`/matches/${match}`);
    const plist = player.getByRole("list", { name: "Adjustments" });
    // ₹5,000 among 3: ₹1,666 each and ₹2 left: ₹1 to the captain (Kabir), ₹1 to the next in the list, Neha (18 Dec 2026).
    expect(sqlValue(`select string_agg(split_part(p.full_name, ' ', 1) || ' ' || (x ->> 'amount_paise'), ', ' order by p.full_name)
      from match_adjustments a, jsonb_array_elements(a.shares) x join profiles p on p.id = (x ->> 'player_id')::uuid where a.match_id = '${match}'`))
      .toBe("Kabir 166700, Neha 166700, Rahul 166600");
    await expect(plist).toContainText("Your part: +₹1,666");
    await expect(plist.getByText("Who shares it")).toHaveCount(0);
    await plist.getByRole("button", { name: "Question this" }).click();
    await plist.getByLabel("What looks wrong? (your captain sees this)").fill("We never ordered new kit");
    await plist.getByRole("button", { name: "Send question" }).click();
    await expect(plist.getByText("Questioned, paused")).toBeVisible();

    // The captain sees it on Home, answers, and in the end cancels it.
    await cap.goto("/dashboard");
    await cap.getByRole("link", { name: /Extra cost questioned/ }).click();
    await expect(list).toContainText("We never ordered new kit");
    await list.getByRole("button", { name: "Answer" }).click();
    await list.getByLabel("Your answer (players see it)").fill("You're right, it was for the other team");
    await list.getByRole("button", { name: "Send answer" }).click();
    await expect(list).toContainText("You're right, it was for the other team");
    await list.getByRole("button", { name: "Cancel it" }).click();
    await list.getByLabel("Why? (players see this)").fill("Kit was for the other team");
    await list.getByRole("button", { name: "Cancel it" }).last().click();
    await expect(list.getByText("Cancelled", { exact: true })).toBeVisible();
    expect(owes(rahul)).toBe(40000);
  });

  test("before 14 days: reopen as before; the captain can archive early once everyone has paid", async ({ as }) => {
    const { team, match, rahul, neha } = await setup(false);
    const cap = await as("kabir");
    await cap.goto(`/matches/${match}`);
    await openTab(cap, "Adjust");
    await expect(cap.getByRole("button", { name: "Reopen to Make Changes" })).toBeVisible();
    await expect(cap.getByRole("button", { name: "Archive Now" })).toHaveCount(0); // they still owe
    await rpc("kabir", "record_payment", { p_team: team, p_player: rahul, p_amount_paise: 40000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString() });
    await rpc("kabir", "record_payment", { p_team: team, p_player: neha, p_amount_paise: 40000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString() });
    await cap.reload();
    await cap.getByRole("button", { name: "Archive Now" }).click();
    await press(cap, "Archive");
    await expect(cap.getByText("Archived", { exact: true }).first()).toBeVisible();
    await expect(cap.getByRole("button", { name: "Add adjustment" })).toBeVisible();
    await expect(rpc("kabir", "reopen_match", { p_match: match })).rejects.toThrow(/archived/);
  });

  test("still questioned after 48 hours: the admin sees it and settles it", async ({ as }) => {
    const { match, kabir } = await setup();
    const adj = await rpc<string>("kabir", "add_adjustment", { p_match: match, p_kind: "extra", p_amount_paise: 300000, p_category: "other",
      p_reason: "Tour bus", p_paid_by: kabir, p_players: null, p_confirm_big: true });
    await rpc("rahul", "question_adjustment", { p_adj: adj, p_reason: "There was no bus" });
    sql(`update match_adjustments set counts_from = now() - interval '1 hour' where id = '${adj}'`);
    const admin = await as("admin");
    await admin.goto("/admin");
    await admin.getByRole("link", { name: /Extra cost questioned, still open/ }).first().click();
    const list = admin.getByRole("list", { name: "Adjustments" });
    await expect(list).toContainText("There was no bus");
    await list.getByRole("button", { name: "Settle this (admin)" }).click();
    await list.getByLabel("Your note for the team").fill("No bus receipt");
    await list.getByRole("button", { name: "Cancel it" }).click();
    await expect(list.getByText("Cancelled", { exact: true })).toBeVisible();
    await expect(list).toContainText("Admin: No bus receipt");
  });
});
