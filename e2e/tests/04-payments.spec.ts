import type { Page } from "@playwright/test";
import { confirm, expect, makeTeam, PEOPLE, press, rpc, sqlValue, test, uid } from "./helpers";

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const utr = () => String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 900) + 100);
const alertOn = (page: Page) => page.locator("[role=alert]:not(#__next-route-announcer__)").first();

/**
 * A team with a finalized ₹900 ground fee split three ways, paid upfront by the captain:
 * Rahul and Neha owe ₹300 each. Optionally Vikram is treasurer (collects instead of the captain).
 */
async function teamWithDues(opts: { treasurer?: boolean } = {}) {
  const players = [
    { name: "Rahul Sharma", phone: PEOPLE.rahul.phone },
    { name: "Neha Kapoor", phone: PEOPLE.neha.phone },
    ...(opts.treasurer ? [{ name: "Vikram Rao", phone: PEOPLE.vikram.phone }] : []),
  ];
  const { team, ids } = await makeTeam("amandeep", "Pay Test " + uid(), players);
  const me = pid(PEOPLE.amandeep.auth);
  if (opts.treasurer) await rpc("amandeep", "set_treasurer", { p_team: team, p_player: ids["Vikram Rao"] });
  const m = await rpc<string>("amandeep", "create_match", {
    p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Dues FC", p_venue: "Test Ground",
    p_players: [me, ids["Rahul Sharma"], ids["Neha Kapoor"]],
  });
  await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 90000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
  await rpc("amandeep", "finalize_match", { p_match: m });
  return { team, ids };
}

/** A choice in card 2, "How did you pay?" (card 1's app tiles have the same names). */
const howPaid = (page: Page, name: string) => page.getByRole("radiogroup", { name: "How did you pay?" }).getByRole("radio", { name });

/** The player submits a UPI payment with a UTR on the Pay screen. */
async function payByUpi(page: Page, team: string, code: string, app = "Google Pay") {
  await page.goto(`/teams/${team}/pay`);
  await howPaid(page, app).click();
  await page.getByLabel("UPI reference (UTR)").fill(code);
  await press(page, /^Submit .*for review$/);
}

const status = (team: string, who: keyof typeof PEOPLE) =>
  sqlValue(`select string_agg(status::text || case when not_received then '/not_received' else '' end, ',' order by created_at)
            from payments where team_id = '${team}' and player_id = '${pid(PEOPLE[who].auth)}'`);

test.describe("Payments", () => {
  test("player pays by UPI with a UTR; it's In Review until the collector approves", async ({ as }) => {
    const { team } = await teamWithDues();
    const rahul = await as("rahul");
    await rahul.goto(`/teams/${team}/pay`);
    await expect(rahul.getByLabel("Amount to pay")).toHaveValue("300");
    // Four app tiles (no BHIM, no "Other UPI app"): pick one, then Make Payment opens that app.
    const apps = rahul.getByRole("radiogroup", { name: "Pay with" });
    await expect(apps.getByRole("radio")).toHaveCount(4);
    await expect(apps.getByRole("radio", { name: "BHIM" })).toHaveCount(0);
    await expect(apps.getByRole("radio", { name: "Other UPI app" })).toHaveCount(0);
    const make = rahul.getByRole("link", { name: /^Make Payment ₹300$/ });
    await expect(rahul.getByRole("button", { name: /^Make Payment ₹300$/ })).toBeDisabled(); // nothing picked yet on a new phone
    await apps.getByRole("radio", { name: "Google Pay" }).click();
    await expect(apps.getByRole("radio", { name: "Google Pay" })).toHaveAttribute("aria-checked", "true");
    // Picking an app also answers "How did you pay?" below.
    await expect(howPaid(rahul, "Google Pay")).toHaveAttribute("aria-checked", "true");
    await expect(make).toHaveAttribute("href",
      /^intent:\/\/pay\?pa=amandeep%40okhdfc&pn=Amandeep%20Singh&am=300\.00.*package=com\.google\.android\.apps\.nbu\.paisa\.user;/);
    await apps.getByRole("radio", { name: "PhonePe" }).click();
    await expect(make).toHaveAttribute("href", /package=com\.phonepe\.app;S\.browser_fallback_url=/);
    // Card 2 still has "Other UPI app", and no BHIM.
    await expect(howPaid(rahul, "Other UPI app")).toBeVisible();
    await expect(howPaid(rahul, "BHIM")).toHaveCount(0);
    // Copy puts the real ID in the clipboard without showing it.
    await rahul.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await rahul.getByRole("button", { name: "Copy UPI ID" }).click();
    await expect(rahul.getByRole("button", { name: "UPI ID copied" })).toBeVisible();
    expect(await rahul.evaluate(() => navigator.clipboard.readText())).toBe("amandeep@okhdfc");
    // The last app used starts picked; an app that isn't installed sends the player back with a hint.
    await rahul.evaluate(() => localStorage.setItem("cs-upi-app", "paytm"));
    await rahul.reload();
    await expect(apps.getByRole("radio", { name: "Paytm" })).toHaveAttribute("aria-checked", "true");
    await expect(make).toHaveAttribute("href", /package=net\.one97\.paytm;/);
    // What Chrome does when the app isn't installed: comes back to this page with a mark.
    await rahul.evaluate(() => { location.hash = "#no-upi-app-gpay"; });
    await expect(rahul.getByText("Google Pay didn't open?")).toBeVisible();
    await expect(rahul).toHaveURL(new RegExp(`/teams/${team}/pay$`));
    // The collector's real UPI ID is only inside the payment link, never shown as text.
    await expect(rahul.getByText("amandeep@okhdfc")).toHaveCount(0);
    // This payment's reference goes in the UPI note; a QR code is there for paying from another phone.
    const ref = (await rahul.getByTestId("pay-ref").locator("p").last().textContent())?.trim() ?? "";
    expect(ref).toMatch(/^CS-[0-9A-F]{6}$/);
    // The note: reference first, then the team and the match this payment clears.
    const tn = () => make.getAttribute("href").then((h) => decodeURIComponent(/tn=([^&#;]*)/.exec(h ?? "")?.[1] ?? ""));
    expect(await tn()).toMatch(new RegExp(`^${ref} Pay Test \\w+ v Dues FC \\d{1,2} [A-Z][a-z]{2}$`));
    expect((await tn()).length).toBeLessThanOrEqual(50);
    await rahul.getByRole("button", { name: /Show QR code/ }).click();
    await expect(rahul.getByTestId("pay-qr").getByRole("img", { name: "UPI QR code for this payment" })).toBeVisible();

    // A short UTR can't be submitted.
    await howPaid(rahul, "PhonePe").click();
    await rahul.getByLabel("UPI reference (UTR)").fill("12345");
    await expect(rahul.getByText("5 of 12 digits")).toBeVisible();
    await expect(rahul.getByRole("button", { name: /for review/ })).toBeDisabled();

    const code = utr();
    await payByUpi(rahul, team, code, "PhonePe");
    await expect(rahul.getByText(/It's In Review until/)).toBeVisible();
    await expect(rahul.getByText("In Review").first()).toBeVisible();
    expect(status(team, "rahul")).toBe("claimed");
    await expect(rahul.getByText(ref).first()).toBeVisible(); // on the receipt

    // The captain sees it on Home and approves it on Payments.
    const cap = await as("amandeep");
    await cap.goto("/dashboard");
    await expect(cap.getByText(/In Review/).first()).toBeVisible();
    await cap.goto(`/teams/${team}/payments`);
    await expect(cap.getByText(`UTR ${code}`)).toBeVisible();
    await expect(cap.getByText(`Note ${ref}`)).toBeVisible(); // what to look for in the bank
    await press(cap, "Approve");
    await expect.poll(() => status(team, "rahul")).toBe("confirmed");
    await expect(cap.getByRole("button", { name: "Approve" })).toHaveCount(0); // the In Review list empties

    await rahul.goto(`/teams/${team}/pay`);
    await expect(rahul.getByText("Paid", { exact: true }).first()).toBeVisible();
    // "Your payments" says which match it paid for (text only), here and on the Payments tab.
    await expect(rahul.getByTestId("paid-for").first()).toHaveText(/^For Dues FC · /);
    await rahul.goto("/payments");
    await expect(rahul.getByTestId("paid-for").first()).toHaveText(/^For Dues FC · /);

    // The same UTR can't be used again, by anyone.
    const neha = await as("neha");
    await payByUpi(neha, team, code);
    await expect(alertOn(neha)).toContainText(/UTR|reference/i);
  });

  test("Not received gives a late mark; Undo within 7 days restores it", async ({ as }) => {
    const { team } = await teamWithDues();
    const neha = await as("neha");
    await payByUpi(neha, team, utr());

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await cap.getByRole("button", { name: "Not received" }).click();
    await cap.getByPlaceholder(/Reason/).fill("Not in my account");
    await press(cap, "Not received");
    await expect.poll(() => status(team, "neha")).toBe("rejected/not_received");

    await neha.goto(`/teams/${team}/pay`);
    await expect(neha.getByText("Not received").first()).toBeVisible();

    await cap.reload();
    await confirm(cap, "Undo: money did arrive", "Undo");
    await expect.poll(() => status(team, "neha")).toBe("confirmed");
  });

  test("reversing an approved payment asks why; 'my mistake' leaves no mark", async ({ as }) => {
    const { team } = await teamWithDues();
    const rahul = await as("rahul");
    await payByUpi(rahul, team, utr());
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await press(cap, "Approve");
    await expect.poll(() => status(team, "rahul")).toBe("confirmed");
    await cap.reload();
    await cap.getByRole("button", { name: "Reverse" }).first().click();
    await expect(cap.getByText("Why are you reversing it?")).toBeVisible();
    await cap.getByText("My mistake").click();
    await cap.getByPlaceholder(/Reason/).fill("Approved the wrong player");
    await press(cap, "Reverse");
    await expect.poll(() => status(team, "rahul")).toBe("rejected");
  });

  test("the collector records cash; the player's dues clear", async ({ as }) => {
    const { team } = await teamWithDues();
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    const nehaOption = await cap.locator('select[aria-label="Player"] option', { hasText: "Neha Kapoor" }).getAttribute("value");
    await cap.getByLabel("Player", { exact: true }).selectOption(nehaOption!);
    await cap.getByLabel("Amount", { exact: true }).last().fill("300");
    await press(cap, "Record cash");
    await expect(cap.getByText("Payment recorded.")).toBeVisible();
    expect(sqlValue(`select net_paise from balances_for('${team}', '${pid(PEOPLE.neha.auth)}')`)).toBe("0");
  });

  test("'Who paid?' lists the squad, owing first; people who left only while they owe; never the collector", async ({ as }) => {
    const { team, ids } = await teamWithDues();
    // Neha leaves still owing; a player who never played leaves owing nothing.
    const quiet = await rpc<string>("amandeep", "add_player", { p_team: team, p_full_name: "Quiet Leaver", p_phone: "98" + String(Date.now()).slice(-8) });
    await rpc("amandeep", "remove_player", { p_team: team, p_player: ids["Neha Kapoor"] });
    await rpc("amandeep", "remove_player", { p_team: team, p_player: quiet });
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    const options = await cap.locator('select[aria-label="Player"] option').allTextContents();
    expect(options[0]).toBe("Who paid?");
    expect(options).toContain("Rahul Sharma, owes ₹300");
    expect(options).toContain("Neha Kapoor (left the team), owes ₹300");
    expect(options.some((o) => o.includes("Quiet Leaver"))).toBe(false);
    expect(options.some((o) => o.includes("Amandeep"))).toBe(false);
    expect(options.some((o) => o === "Former player" || o.startsWith("Former player,"))).toBe(false);
    // The date field stays inside its card on a narrow phone screen.
    const date = await cap.getByLabel("Date received").boundingBox();
    const card = await cap.locator("form", { has: cap.getByLabel("Date received") }).boundingBox();
    expect(date!.x + date!.width).toBeLessThanOrEqual(card!.x + card!.width);
  });

  test("everyone who played sees each share of the match and who has paid it", async ({ as }) => {
    const { team, ids } = await teamWithDues();
    const match = sqlValue(`select id from matches where team_id = '${team}'`);
    await rpc("amandeep", "record_payment", { p_team: team, p_player: ids["Neha Kapoor"], p_amount_paise: 30000, p_direction: "in",
      p_method: "cash", p_paid_at: new Date().toISOString(), p_note: null });
    const rahul = await as("rahul");
    await rahul.goto(`/matches/${match}`);
    await expect(rahul.getByRole("heading", { name: /Who pays what/ })).toBeVisible();
    const row = (who: string) => rahul.getByRole("listitem").filter({ hasText: who });
    await expect(row("Neha Kapoor")).toContainText("₹300");
    await expect(row("Neha Kapoor")).toContainText("Paid");
    await expect(row("Rahul Sharma")).toContainText("Not paid");
    await expect(row("Amandeep Singh").last()).toContainText("Collects");
  });

  test("treasurer collects, pays the captain back, and the team is All square; a hand-over after removal", async ({ as }) => {
    const { team } = await teamWithDues({ treasurer: true });
    // Both players pay the treasurer.
    for (const who of ["rahul", "neha"] as const) {
      const p = await as(who);
      await payByUpi(p, team, utr());
    }
    const vik = await as("vikram");
    await vik.goto(`/teams/${team}/payments`);
    await press(vik, "Approve");
    await vik.reload();
    await press(vik, "Approve");
    await expect.poll(() => sqlValue(`select held_paise from balances_for('${team}', '${pid(PEOPLE.vikram.auth)}')`)).toBe("60000");

    // The captain paid the ground upfront: the treasurer pays him back from what he holds.
    await vik.goto(`/teams/${team}/payments`);
    await expect(vik.getByRole("heading", { name: "Pay players back" })).toBeVisible();
    // Paying back by UPI works like the Pay screen: pick an app, then Make Payment names who gets it.
    await vik.getByRole("button", { name: /^1\. Pay ₹\d+ by UPI$/ }).click();
    const backApps = vik.getByRole("radiogroup", { name: "Pay with" });
    await expect(backApps.getByRole("radio")).toHaveCount(4);
    await backApps.getByRole("radio", { name: "Google Pay" }).click();
    await expect(vik.getByRole("link", { name: /^Make Payment ₹\d+ to Amandeep$/ }))
      .toHaveAttribute("href", /^intent:\/\/pay\?pa=amandeep%40okhdfc.*tn=CricSplit%20Pay%20Test%20\w+%20refund.*package=com\.google\.android\.apps\.nbu\.paisa\.user;/);
    await press(vik, "Paid in cash");
    await expect(vik.getByText(/paid back\./).first()).toBeVisible();
    await vik.goto(`/teams/${team}`);
    await vik.getByRole("tab", { name: /Dues/ }).click();
    await expect(vik.getByText("All square")).toBeVisible();

    // New money, then the captain removes the treasurer: what he holds must be handed over.
    const me = pid(PEOPLE.amandeep.auth);
    const m = await rpc<string>("amandeep", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Second FC", p_venue: "Test Ground",
      p_players: [me, pid(PEOPLE.rahul.auth)],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 20000, p_category: "balls", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });
    await rpc("vikram", "record_payment", { p_team: team, p_player: pid(PEOPLE.rahul.auth), p_amount_paise: 10000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString() });
    await rpc("amandeep", "set_treasurer", { p_team: team, p_player: null });

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await expect(cap.getByRole("heading", { name: "Team money held by others" })).toBeVisible();
    await press(cap, "Received in cash");
    await expect(cap.getByText(/Recorded: you received/)).toBeVisible();
    expect(sqlValue(`select count(*) from money_transfers where team_id = '${team}'`)).toBe("1");
  });

  test("Form updates when a payment is approved", async ({ as }) => {
    const { team } = await teamWithDues();
    const before = sqlValue(`select score_updated_at from profiles where auth_user_id = '${PEOPLE.rahul.auth}'`);
    const rahul = await as("rahul");
    await payByUpi(rahul, team, utr());
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await press(cap, "Approve");
    await expect.poll(() => sqlValue(`select score_updated_at from profiles where auth_user_id = '${PEOPLE.rahul.auth}'`)).not.toBe(before);
    expect(sqlValue(`select pay_grade is not null from profiles where auth_user_id = '${PEOPLE.rahul.auth}'`)).toBe("t");
  });
});

test.describe("Team page", () => {
  test("open matches look different from settled ones; payments clear the oldest match first", async ({ as }) => {
    const { team, ids } = await teamWithDues();
    const me = pid(PEOPLE.amandeep.auth);
    const day = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    // An older match (₹100 each) and a draft.
    const old = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day(5), p_opponent: "Old Boys", p_venue: "Test Ground",
      p_players: [me, ids["Rahul Sharma"], ids["Neha Kapoor"]] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: old, p_amount_paise: 30000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: old });
    await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day(-2), p_opponent: "Next Week", p_venue: "Test Ground", p_players: [me] });
    // Rahul and Neha each pay ₹100: the old match is settled, Dues FC still collecting.
    for (const who of ["Rahul Sharma", "Neha Kapoor"])
      await rpc("amandeep", "record_payment", { p_team: team, p_player: ids[who], p_amount_paise: 10000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString() });

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}`);
    const row = (t: string) => cap.getByRole("link").filter({ hasText: t });
    await expect(row("Dues FC")).toHaveAttribute("data-stage", "collecting");
    await expect(row("Dues FC")).toContainText("0 of 2 paid, ₹900 total");
    await expect(row("Dues FC")).toContainText("₹600");
    await expect(row("Old Boys")).toHaveAttribute("data-stage", "settled");
    await expect(row("Old Boys")).toContainText("Settled");
    await expect(row("Next Week")).toHaveAttribute("data-stage", "draft");
    // Open matches come before the Settled ones.
    const order = await cap.locator("a[data-stage]").evaluateAll((els) => els.map((e) => e.getAttribute("data-stage")));
    expect(order.indexOf("settled")).toBeGreaterThan(order.lastIndexOf("collecting"));

    // Rahul sees his own version.
    const rahul = await as("rahul");
    await rahul.goto(`/teams/${team}`);
    await expect(rahul.getByRole("link").filter({ hasText: "Old Boys" })).toContainText("Paid");
    await expect(rahul.getByRole("link").filter({ hasText: "Dues FC" })).toContainText("₹300");

    // The squad is one compact card, on the Squad tab.
    await cap.getByRole("tab", { name: /Squad/ }).click();
    await expect(cap.getByRole("link", { name: "View and manage squad" })).toContainText("3 players");
    await cap.getByRole("link", { name: "View and manage squad" }).click();
    await expect(cap).toHaveURL(new RegExp(`/teams/${team}/players$`));
    await rahul.getByRole("tab", { name: /Squad/ }).click();
    await expect(rahul.getByRole("link", { name: "View squad" })).toBeVisible();
  });
});
