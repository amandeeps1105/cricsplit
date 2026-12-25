import { expect, makeTeam, newPerson, openTab, openHistory, PEOPLE, rpc, sql, sqlValue, test, uid } from "./helpers";

/**
 * Owner, 15 Dec 2026 (found testing a one-payer match on Beta):
 * - In Review: approve a payment as paid another way ("Paid in cash instead?" → Approve as cash). The history then
 *   shows the right method; amount and payment time stay the same.
 * - Record a payment: a player whose whole due is already In Review isn't offered for recording; he's listed with
 *   "Approve it instead", which jumps to his In Review card. Part In Review shows what's left.
 */
test.describe("In Review: approve another way, and Approve it instead", () => {
  test("approve as cash, and Record a payment points to the In Review card", async ({ as }) => {
    const sam = newPerson(`Sam Review ${uid()}`);
    const { team, ids } = await makeTeam("amandeep", "Review XI " + uid(), [
      { name: "Rahul Sharma", phone: PEOPLE.rahul.phone }, { name: sam.name, phone: sam.phone },
    ]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    sql("update app_settings set on_value = false where key = 'advance_open'");
    try {
      // The captain paid ₹900; Rahul and Sam owe ₹300 each.
      const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Review CC", p_venue: "Test Ground",
        p_players: [me, ids["Rahul Sharma"], ids[sam.name]] });
      await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 90000, p_category: "ground", p_description: null,
        p_paid_by: me, p_split_type: "all", p_sharers: [] });
      await rpc("amandeep", "finalize_match", { p_match: m });

      // Rahul says he paid all ₹300 by Google Pay; Sam has ₹100 of his ₹300 In Review (recorded straight in the table:
      // he has never logged in, so he can't submit it himself).
      const utr = String(Date.now()).slice(-12).padStart(12, "7");
      const rahulPay = await rpc<string>("rahul", "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "upi", p_app: "gpay", p_utr: utr });
      sql(`insert into payments (team_id, player_id, amount_paise, direction, method, status, paid_at, created_by, claimed_by_player, handled_by)
           values ('${team}', '${ids[sam.name]}', 10000, 'in', 'cash', 'claimed', now(), '${ids[sam.name]}', true, '${me}')`);

      const cap = await as("amandeep");
      await cap.goto(`/teams/${team}/payments`);

      await openTab(cap, "Record");
      // Record a payment: Rahul is under "Already In Review", not in the list; Sam shows what's left.
      const waiting = cap.getByTestId("record-in-review");
      await expect(waiting).toContainText("Rahul Sharma");
      await expect(waiting).toContainText("₹300 In Review");
      await expect(waiting).not.toContainText(sam.name);
      const options = await cap.locator("select option:not([disabled])").allTextContents();
      expect(options.some((o) => o.includes("Rahul Sharma"))).toBe(false);
      expect(options.some((o) => o.includes(sam.name) && o.includes("owes ₹200 more (₹100 In Review)"))).toBe(true);

      // "Approve it instead" jumps to Rahul's In Review card.
      await waiting.getByRole("link", { name: "Approve it instead" }).click();
      await expect(cap).toHaveURL(new RegExp(`#review-${rahulPay}$`));
      const card = cap.locator(`#review-${rahulPay}`);
      await expect(card).toBeInViewport();

      // The same link works again after going back to Record.
      await openTab(cap, "Record");
      await waiting.getByRole("link", { name: "Approve it instead" }).click();
      await expect(card).toBeInViewport();

      // He actually paid cash: approve it as cash.
      await card.getByText("Paid in cash instead?").click();
      await expect(card).toContainText("Rahul said Google Pay");
      await card.getByRole("button", { name: "Approve as cash" }).click();
      await expect(cap.locator(`#review-${rahulPay}`)).toHaveCount(0);
      expect(sqlValue(`select status || '/' || method || '/' || coalesce(pay_app, '-') || '/' || coalesce(utr, '-') from payments where id = '${rahulPay}'`))
        .toBe("confirmed/cash/-/-");

      // Rahul is square now: gone from "Already In Review" and from the list. Sam's cash claim offers the UPI way.
      await expect(cap.getByTestId("record-in-review")).toHaveCount(0);
      const samCard = cap.locator("li[id^=review-]").filter({ hasText: sam.name });
      await expect(samCard.getByText("Paid by UPI instead?")).toBeVisible();
    } finally {
      sql("update app_settings set on_value = true where key = 'advance_open'");
    }
  });

  test("with everything In Review, Home and the match page say In Review instead of Pay; the button lines up with the cards", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "Waiting XI " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Wait CC", p_venue: "Test Ground",
      p_players: [me, ids["Rahul Sharma"]] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 40000, p_category: "ground", p_description: null,
      p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });

    const rahul = await as("rahul");
    // Before paying: the match page's Pay button, as wide as the cards (phone and wider screen).
    for (const width of [390, 700]) {
      await rahul.setViewportSize({ width, height: 860 });
      await rahul.goto(`/matches/${m}`);
      const pay = rahul.getByRole("link", { name: /Pay ₹200/ });
      await expect(pay).toBeVisible();
      const box = (await rahul.getByTestId("pay-bar").boundingBox())!;
      const main = await rahul.locator("main").first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { left: r.left + parseFloat(st.paddingLeft), right: r.right - parseFloat(st.paddingRight) };
      });
      expect(Math.abs(box.x - main.left), `left edge at ${width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(box.x + box.width - main.right), `right edge at ${width}px`).toBeLessThanOrEqual(1);
    }

    // Home before: what the Pay button asks for (Rahul is in other test teams too).
    await rahul.goto("/dashboard");
    const before = (await rahul.getByTestId("home-pay").textContent()) ?? "";

    // He sends all ₹200 for review (cash): both buttons rest as "In Review".
    await rpc("rahul", "claim_payment", { p_team: team, p_amount_paise: 20000, p_method: "cash", p_app: null, p_utr: null });
    await rahul.goto(`/matches/${m}`);
    await expect(rahul.getByTestId("match-in-review-label")).toHaveText("In Review");
    await expect(rahul.getByTestId("match-in-review")).toHaveText(/In ReviewWaiting for \S+ to approve₹200$/);
    await expect(rahul.getByRole("link", { name: /Pay ₹200/ })).toHaveCount(0);
    await rahul.goto("/dashboard");
    // Home sums every team Rahul is in; the button asks only for what isn't In Review yet.
    const waiting = rahul.getByTestId("home-in-review");
    const payNow = rahul.getByTestId("home-pay");
    await expect(waiting.or(payNow)).toBeVisible();
    if (await payNow.count()) {
      const toPaise = (t: string) => Math.round(Number((t.match(/₹([\d,]+(?:\.\d+)?)/)?.[1] ?? "0").replace(/,/g, "")) * 100);
      expect(toPaise(before) - toPaise((await payNow.textContent()) ?? "")).toBe(20000);
    }
  });

  test("Take it back: the player withdraws his In Review payment; no late mark, the captain is told, no Undo", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "Back XI " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Back CC", p_venue: "Test Ground",
      p_players: [me, ids["Rahul Sharma"]] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 40000, p_category: "ground", p_description: null,
      p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });
    const pay = await rpc<string>("rahul", "claim_payment", { p_team: team, p_amount_paise: 20000, p_method: "cash", p_app: null, p_utr: null });

    const rahul = await as("rahul");
    await rahul.goto(`/teams/${team}/pay`);
    const row = rahul.locator("li").filter({ has: rahul.getByRole("button", { name: "Take it back" }) }).first();
    await row.getByRole("button", { name: "Take it back" }).click();
    await row.getByRole("button", { name: "Take it back" }).last().click();   // confirm
    await expect.poll(() => sqlValue(`select status || '/' || coalesce(reject_kind, '-') || '/' || not_received from payments where id = '${pay}'`))
      .toBe("rejected/withdrawn/false");
    await rahul.goto(`/teams/${team}/pay`);
    await expect(rahul.getByRole("button", { name: "Take it back" })).toHaveCount(0);
    await expect(rahul.getByText("Taken back", { exact: true }).first()).toBeVisible();

    // The captain: a bell item, "Taken back" in History, and no Undo for it.
    expect(sqlValue(`select count(*) from notifications where kind = 'payment_taken_back' and payment_id = '${pay}'`)).toBe("1");
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openHistory(cap);
    const hist = cap.locator("li").filter({ hasText: "Taken back" }).filter({ hasText: "Rahul" }).first();
    await expect(hist).toBeVisible();
    await expect(hist.getByRole("button", { name: /Undo/ })).toHaveCount(0);
  });

  test("Take it back limit: the captain sees the count, a late Approve says he took it back, a third is refused", async ({ as }) => {
    // Owner, 16 Dec 2026: 2 take-backs per team in 7 days; the captain sees how many in the last 30 days.
    const { team, ids } = await makeTeam("amandeep", "Limit XI " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Limit CC", p_venue: "Test Ground",
      p_players: [me, ids["Rahul Sharma"]] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 40000, p_category: "ground", p_description: null,
      p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });
    const claim = (paise: number) => rpc<string>("rahul", "claim_payment", { p_team: team, p_amount_paise: paise, p_method: "cash", p_app: null, p_utr: null });

    // One taken back already; he sends it again.
    await rpc("rahul", "take_back_payment", { p_payment: await claim(20000) });
    const second = await claim(20000);

    // The captain sees the count on the card.
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    const card = cap.locator(`#review-${second}`);
    await expect(card.getByTestId("taken-back-count")).toHaveText("Took back 1 payment in the last 30 days");

    // Rahul takes it back while the captain has the page open; the captain's Approve then says so and the card goes.
    await rpc("rahul", "take_back_payment", { p_payment: second });
    await card.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(cap.getByText("Rahul took this payment back, so there's nothing to approve.")).toBeVisible();
    await expect(cap.locator(`#review-${second}`)).toHaveCount(0);
    expect(sqlValue(`select status || '/' || reject_kind from payments where id = '${second}'`)).toBe("rejected/withdrawn");

    // A third take-back in 7 days is refused; the payment stays In Review.
    const third = await claim(20000);
    await expect(rpc("rahul", "take_back_payment", { p_payment: third })).rejects.toThrow(/taken back 2 payments in this team this week/);
    expect(sqlValue(`select status from payments where id = '${third}'`)).toBe("claimed");
    await cap.goto(`/teams/${team}/payments`);
    await expect(cap.locator(`#review-${third}`).getByTestId("taken-back-count")).toHaveText("Took back 2 payments in the last 30 days");
  });
});
