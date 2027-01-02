import type { Page } from "@playwright/test";
import { confirm, expect, makeTeam, openTab, openHistory, PEOPLE, press, rpc, sql, sqlValue, submitButton, test, toStep2, uid, SAFARI } from "./helpers";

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

/** The player submits a UPI payment with a UTR (no screenshot) on the Pay screen. */
async function payByUpi(page: Page, team: string, code: string, app = "Google Pay") {
  await page.goto(`/teams/${team}/pay`);
  await toStep2(page);
  await howPaid(page, app).click();
  await page.getByRole("button", { name: "Can't upload? Enter the UTR instead" }).click();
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
    // Paying by QR (28 Nov 2026): no "Make Payment" links (UPI apps refuse them for a personal UPI ID).
    // The QR code shows at once, with "Save QR to gallery" and the steps; nothing opens a UPI app.
    await expect(rahul.getByRole("link", { name: /Make Payment/ })).toHaveCount(0);
    await expect(rahul.getByRole("radiogroup", { name: "Pay with" })).toHaveCount(0);
    const qr = rahul.getByTestId("pay-qr");
    await expect(qr.getByRole("img", { name: "UPI QR code: ₹300 to Amandeep" })).toBeVisible();
    await expect(qr.getByRole("list", { name: "How to pay with the QR code" })).toContainText("gallery");
    await expect(rahul.locator('a[href^="intent:"], a[href^="upi:"], a[href^="gpay:"], a[href^="phonepe:"]')).toHaveCount(0);
    const upiLink = async () => (await qr.getAttribute("data-upi-link")) ?? "";
    expect(await upiLink()).toMatch(/^upi:\/\/pay\?pa=amandeep%40okhdfc&pn=Amandeep%20Singh&am=300\.00&cu=INR&tn=/);
    if (SAFARI) {
      // iPhone: the share sheet's "Save Image" puts the picture in Photos. The sheet itself is the phone's, so a stand-in catches it.
      await rahul.evaluate(() => {
        Object.assign(navigator, { canShare: () => true, share: async (d: ShareData) => { (window as unknown as { __shared: string }).__shared = d.files![0].name; } });
      });
      await rahul.getByRole("button", { name: "Save QR to Photos" }).click();
      await expect.poll(() => rahul.evaluate(() => (window as unknown as { __shared?: string }).__shared ?? "")).toMatch(/^CricSplit-pay-CS-[0-9A-F]{6}-300\.png$/);
    } else {
      // Saving downloads the picture (it lands in the phone's gallery).
      const download = rahul.waitForEvent("download");
      await rahul.getByRole("button", { name: "Save QR to gallery" }).click();
      expect((await download).suggestedFilename()).toMatch(/^CricSplit-pay-CS-[0-9A-F]{6}-300\.png$/);
      await expect(rahul.getByRole("button", { name: /^Saved\./ })).toBeVisible();
      // Copy puts the real ID in the clipboard without showing it.
      await rahul.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await rahul.getByRole("button", { name: "Copy the UPI ID" }).click();
      await expect(rahul.getByRole("button", { name: "UPI ID copied" })).toBeVisible();
      expect(await rahul.evaluate(() => navigator.clipboard.readText())).toBe("amandeep@okhdfc");
    }
    // The collector's real UPI ID is only inside the QR code, never shown as text.
    await expect(rahul.getByText("amandeep@okhdfc")).toHaveCount(0);
    // This payment's reference goes in the UPI note.
    const ref = (await rahul.getByTestId("pay-ref").locator("p").last().textContent())?.trim() ?? "";
    expect(ref).toMatch(/^CS-[0-9A-F]{6}$/);
    // The note: reference first, then the team and the match this payment clears.
    const tn = async () => decodeURIComponent(/tn=([^&#;]*)/.exec(await upiLink())?.[1] ?? "");
    expect(await tn()).toMatch(new RegExp(`^${ref} Rahul S, Pay Test \\w+ v Dues FC \\d{1,2} [A-Z][a-z]{2}$`));
    expect((await tn()).length).toBeLessThanOrEqual(50);

    // Section T: UPI needs a screenshot or the UTR; a short UTR can't be submitted.
    await toStep2(rahul);
    // "How did you pay?" has the four apps and "Other UPI app", no BHIM.
    await expect(howPaid(rahul, "Other UPI app")).toBeVisible();
    await expect(howPaid(rahul, "BHIM")).toHaveCount(0);
    await howPaid(rahul, "PhonePe").click();
    await expect(rahul.getByRole("button", { name: "Add payment screenshot" })).toBeVisible();
    await expect(rahul.getByTestId("proof-needed")).toHaveText("Add your payment screenshot, or the UTR if you can't.");
    await expect(submitButton(rahul)).toBeDisabled();
    await rahul.getByRole("button", { name: "Can't upload? Enter the UTR instead" }).click();
    await rahul.getByLabel("UPI reference (UTR)").fill("12345");
    await expect(rahul.getByText("5 of 12 digits")).toBeVisible();
    await expect(submitButton(rahul)).toBeDisabled();

    const code = utr();
    await payByUpi(rahul, team, code, "PhonePe");
    await expect(rahul.getByText("Your payment time is locked.")).toBeVisible();
    await expect(rahul.getByText("In Review").first()).toBeVisible();
    expect(status(team, "rahul")).toBe("claimed");
    await expect(rahul.getByText(ref).first()).toBeVisible(); // on the receipt

    // The captain sees it on Home and approves it on Payments.
    const cap = await as("amandeep");
    await cap.goto("/dashboard");
    await expect(cap.getByText(/In Review/).first()).toBeVisible();
    await cap.goto(`/teams/${team}/payments`);
    await expect(cap.getByTestId("proof-row").filter({ hasText: new RegExp(`UTR\\s*${code}`) })).toBeVisible();
    await expect(cap.getByTestId("pay-ref").filter({ hasText: ref })).toBeVisible(); // what to look for in the bank
    await press(cap, "Approve");
    await expect.poll(() => status(team, "rahul")).toBe("confirmed");
    await expect(cap.getByRole("button", { name: "Approve" })).toHaveCount(0); // the In Review list empties

    await rahul.goto(`/teams/${team}/pay`);
    await expect(rahul.getByText("Paid", { exact: true }).first()).toBeVisible();
    // "Your payments" says which match it paid for (text only), here and on the Payments tab.
    await expect(rahul.getByTestId("paid-for").first()).toHaveText(/^For Dues FC | /);
    await rahul.goto("/payments");
    await expect(rahul.getByTestId("paid-for").first()).toHaveText(/^For Dues FC | /);

    // The same UTR can't be used again, by anyone.
    const neha = await as("neha");
    await payByUpi(neha, team, code);
    await expect(alertOn(neha)).toContainText(/UTR|reference/i);
  });

  test("iPhone: Save QR to Photos opens the share sheet with the picture straight from the tap", async ({ as }) => {
    const { team } = await teamWithDues();
    const rahul = await as("rahul");
    // Act as Safari on an iPhone, with a share sheet that records what it was given. Like Safari, it
    // refuses unless it's called right after the tap (no waiting on other work in between).
    await rahul.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" });
      const w = window as unknown as { shared: string[]; tapAt: number };
      w.shared = [];
      w.tapAt = 0;
      document.addEventListener("click", () => { w.tapAt = performance.now(); }, true);
      Object.defineProperty(navigator, "canShare", { value: () => true });
      Object.defineProperty(navigator, "share", {
        value: async (d: { files?: File[] }) => {
          if (performance.now() - w.tapAt > 50) throw new DOMException("not after a tap", "NotAllowedError");
          w.shared.push(...(d.files ?? []).map((f) => `${f.name}|${f.type}|${f.size > 1000}`));
        },
      });
    });
    await rahul.goto(`/teams/${team}/pay`);
    await expect(rahul.getByText("press and hold it")).toBeVisible();
    const save = rahul.getByRole("button", { name: "Save QR to Photos" });
    await expect(save).toBeEnabled();
    await save.click();
    await expect(rahul.getByRole("button", { name: /^Saved\./ })).toBeVisible();
    expect(await rahul.evaluate(() => (window as unknown as { shared: string[] }).shared))
      .toEqual([expect.stringMatching(/^CricSplit-pay-CS-[0-9A-F]{6}-300\.png\|image\/png\|true$/)]);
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
    await openHistory(cap);
    await confirm(cap, "Undo: money did arrive", "Undo");
    await expect.poll(() => status(team, "neha")).toBe("confirmed");
  });

  test("History names each payment's match; Reverse only while the admin switch is on, and it asks why", async ({ as }) => {
    const { team } = await teamWithDues();
    const rahul = await as("rahul");
    await payByUpi(rahul, team, utr());
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await press(cap, "Approve");
    await expect.poll(() => status(team, "rahul")).toBe("confirmed");
    try {
      // Off (the default on Live): no Reverse for the captain, and the database refuses it too.
      sql("update app_settings set on_value = false where key = 'reverse_open'");
      await cap.reload();
      await openHistory(cap);
      await expect(cap.getByTestId("history-item").first().getByTestId("history-for")).toHaveText(/^For vs .+, \d+ \w+$/);
      await expect(cap.getByRole("button", { name: "Reverse" })).toHaveCount(0);
      const paymentId = sqlValue(`select id from payments where team_id = '${team}' and status = 'confirmed' limit 1`);
      await expect(rpc("amandeep", "reject_payment", { p_payment: paymentId, p_reason: "test", p_never_arrived: false }))
        .rejects.toThrow(/Reversing payments is switched off/);
      // On: Reverse asks why; "my mistake" leaves no mark.
      sql("update app_settings set on_value = true where key = 'reverse_open'");
      await cap.reload();
      await cap.getByRole("button", { name: "Reverse" }).first().click();
      await expect(cap.getByText("Why are you reversing it?")).toBeVisible();
      await cap.getByText("My mistake").click();
      await cap.getByPlaceholder(/Reason/).fill("Approved the wrong player");
      await press(cap, "Reverse");
      await expect.poll(() => status(team, "rahul")).toBe("rejected");
    } finally {
      sql("update app_settings set on_value = true where key = 'reverse_open'");
    }
  });

  test("History shows the latest 3 payments, then 10 more at a time", async ({ as }) => {
    const { team } = await teamWithDues();
    const neha = pid(PEOPLE.neha.auth);
    const at = new Date().toISOString();
    for (let i = 0; i < 12; i++) {
      await rpc("amandeep", "record_payment", { p_team: team, p_player: neha, p_amount_paise: 100 + i, p_direction: "in", p_method: "cash", p_paid_at: at });
    }
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await expect(cap.getByTestId("history-item")).toHaveCount(3);
    await expect(cap.getByTestId("show-more")).toHaveText("Show 9 more");
    await cap.getByTestId("show-more").click();
    await expect(cap.getByTestId("history-item")).toHaveCount(12);
    await expect(cap.getByTestId("show-more")).toHaveCount(0);
  });

  test("the collector records cash; the player's dues clear", async ({ as }) => {
    const { team } = await teamWithDues();
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Record");
    const nehaOption = await cap.locator('select[aria-label="Player"] option', { hasText: "Neha Kapoor" }).getAttribute("value");
    await cap.getByLabel("Player", { exact: true }).selectOption(nehaOption!);
    await cap.getByLabel("Amount", { exact: true }).last().fill("300");
    // Cash is picked to start with, and there's no details box for cash.
    await expect(cap.getByRole("radio", { name: "Cash" })).toHaveAttribute("aria-checked", "true");
    await expect(cap.getByLabel("UPI details (optional)")).toHaveCount(0);
    await press(cap, "Record payment");
    // Section T2: the details written out first; Go back saves nothing.
    const box = cap.getByTestId("confirm-box");
    await expect(box).toContainText("₹300 from Neha Kapoor, paid by cash.");
    await box.getByRole("button", { name: "Go back" }).click();
    await expect(box).toHaveCount(0);
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("0");
    await press(cap, "Record payment");
    await press(cap, "Yes, record it");
    // A tick that can't be missed, and the form is empty again: a second tap can't record it twice (owner, 28 Dec 2026).
    await expect(cap.getByTestId("done-box")).toContainText("Payment Recorded₹300 from Neha Kapoor");
    await expect(cap.getByTestId("done-box")).toHaveCount(0);
    await expect(cap.getByLabel("Player", { exact: true })).toHaveValue("");
    await expect(cap.getByLabel("Amount", { exact: true }).last()).toHaveValue("");
    await expect(cap.getByText("Payment recorded.")).toBeVisible();
    expect(sqlValue(`select net_paise from balances_for('${team}', '${pid(PEOPLE.neha.auth)}')`)).toBe("0");
  });

  test("the collector records a UPI payment with its details; they show in History", async ({ as }) => {
    const { team } = await teamWithDues();
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Record");
    const nehaOption = await cap.locator('select[aria-label="Player"] option', { hasText: "Neha Kapoor" }).getAttribute("value");
    await cap.getByLabel("Player", { exact: true }).selectOption(nehaOption!);
    await cap.getByLabel("Amount", { exact: true }).last().fill("300");
    await cap.getByRole("radio", { name: "UPI" }).click();
    await cap.getByLabel("UPI details (optional)").fill("Google Pay 412345678901");
    // Back to Cash hides the box; UPI again starts it empty.
    await cap.getByRole("radio", { name: "Cash" }).click();
    await expect(cap.getByLabel("UPI details (optional)")).toHaveCount(0);
    await cap.getByRole("radio", { name: "UPI" }).click();
    await cap.getByLabel("UPI details (optional)").fill("Google Pay 412345678901");
    await press(cap, "Record payment");
    await expect(cap.getByTestId("confirm-box")).toContainText("paid by UPI, no screenshot.");
    await press(cap, "Yes, record it");
    await expect(cap.getByText("Payment recorded.")).toBeVisible();
    expect(sqlValue(`select method || '|' || note || '|' || status from payments where team_id = '${team}' and player_id = '${pid(PEOPLE.neha.auth)}'`))
      .toBe("upi|Google Pay 412345678901|confirmed");
    await cap.reload();
    await openHistory(cap);
    await expect(cap.getByText(/^Google Pay, .*\. UTR 412345678901/)).toBeVisible();
  });

  test("'Who paid?' lists the squad, owing first; people who left only while they owe; never the collector", async ({ as }) => {
    const { team, ids } = await teamWithDues();
    // Neha leaves still owing; a player who never played leaves owing nothing.
    const quiet = await rpc<string>("amandeep", "add_player", { p_team: team, p_full_name: "Quiet Leaver", p_phone: "98" + String(Date.now()).slice(-8) });
    await rpc("amandeep", "remove_player", { p_team: team, p_player: ids["Neha Kapoor"] });
    await rpc("amandeep", "remove_player", { p_team: team, p_player: quiet });
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Record");
    const options = await cap.locator('select[aria-label="Player"] option').allTextContents();
    expect(options[0]).toBe("Choose a player");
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
    await rahul.getByRole("tab", { name: "Squad" }).click();
    await expect(rahul.getByRole("heading", { name: /Who pays what/ })).toBeVisible();
    // How many have paid and who collects, on their own lines; the (i) sits beside the waived line (owner, 24 Dec 2026).
    await expect(rahul.getByTestId("squad-paid")).toHaveText("2 of 3 players have paidAmandeep collects the money for this match");
    await expect(rahul.getByTestId("waived-line").getByRole("button")).toBeVisible();
    // Who pays what rows (the cost list can now open to show names too).
    const row = (who: string) => rahul.getByTestId("who-owes").getByRole("listitem").filter({ hasText: who });
    await expect(row("Neha Kapoor")).toContainText("₹300");
    await expect(row("Neha Kapoor")).toContainText("Paid");
    await expect(row("Rahul Sharma")).toContainText("Not paid");
    await expect(row("Amandeep Singh").last()).toContainText("Collects");
    // A finalized cost opens to say who shared it, so its row doesn't.
    await rahul.getByRole("tab", { name: "Cost Split" }).click();
    await expect(rahul.getByTestId("split-explained")).toContainText("Paid by Amandeep Singh");
    await expect(rahul.getByTestId("split-explained").getByText(/^Shared among/)).toHaveCount(0);
    // A teammate's card: when he last played for this team.
    await rahul.getByRole("tab", { name: "Squad" }).click();
    await row("Neha Kapoor").getByRole("button", { name: "Neha Kapoor" }).click();
    await expect(rahul.getByTestId("player-card")).toContainText(/Last played \d+ \w+/);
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
    await openTab(vik, "Pay Back");
    await expect(vik.getByRole("heading", { name: "Pay Players Back" })).toBeVisible();
    // Paying back by UPI works like the Pay screen: a QR code for who gets it.
    await vik.getByRole("button", { name: /^1\. Pay ₹\d+ by UPI$/ }).click();
    const backQr = vik.getByTestId("pay-qr");
    await expect(backQr.getByRole("img", { name: /^UPI QR code: ₹\d+ to Amandeep$/ })).toBeVisible();
    expect(await backQr.getAttribute("data-upi-link")).toMatch(/^upi:\/\/pay\?pa=amandeep%40okhdfc.*tn=CricSplit%20Pay%20Test%20\w+%20refund$/);
    await press(vik, "Paid in cash");
    await expect(vik.getByTestId("confirm-box")).toContainText(/paid back to Amandeep Singh by cash\./);
    await press(vik, "Yes, record it");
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
    await openTab(cap, "Pay Back");
    await expect(cap.getByRole("heading", { name: "Team Money Held by Others" })).toBeVisible();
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
    await expect(row("Dues FC")).toContainText("Collecting, ₹900 total");
    await expect(row("Dues FC")).toContainText("1 of 3 paid");
    await expect(row("Dues FC")).toContainText("To collect");
    await expect(row("Dues FC")).toContainText("₹600");
    const oldBoys = (p: typeof cap) => p.getByRole("listitem").filter({ hasText: "Old Boys" });
    await expect(cap.getByRole("link", { name: /vs Old Boys/ })).toHaveAttribute("data-stage", "settled");
    await expect(oldBoys(cap)).toContainText("Total Match Cost : ₹300");
    await expect(oldBoys(cap).getByTestId("your-share")).toContainText("₹100");
    await expect(row("Next Week")).toHaveAttribute("data-stage", "draft");
    // Open matches come before the Settled ones.
    const order = await cap.locator("a[data-stage]").evaluateAll((els) => els.map((e) => e.getAttribute("data-stage")));
    expect(order.indexOf("settled")).toBeGreaterThan(order.lastIndexOf("collecting"));

    // Rahul sees his own version.
    const rahul = await as("rahul");
    await rahul.goto(`/teams/${team}`);
    await oldBoys(rahul).getByRole("button", { name: "Paid", exact: true }).click();
    await expect(rahul.getByRole("note")).toHaveText("Paid");
    await expect(rahul.getByRole("link").filter({ hasText: "Dues FC" })).toContainText("₹300");

    // The Squad tab lists everyone, with the way to manage them under it.
    await cap.getByRole("tab", { name: /Squad/ }).click();
    await expect(cap.getByTestId("squad-list").getByRole("listitem")).toHaveCount(3);
    await cap.getByRole("link", { name: "Add Players and Manage Squad" }).click();
    await expect(cap).toHaveURL(new RegExp(`/teams/${team}/players$`));
    await rahul.getByRole("tab", { name: /Squad/ }).click();
    await expect(rahul.getByRole("link", { name: "View Team Profile" })).toBeVisible();
  });

  // 28 Dec 2026: his own payments were picked out of the newest 60 of everyone he can see, so a busy team pushed them off.
  test("a busy captain still sees his own payment under Your payments", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Busy Team " + uid(), [{ name: "Neha Kapoor", phone: PEOPLE.neha.phone }]);
    const who = (name: string) => sqlValue(`select player_id from team_members m join profiles p on p.id = m.player_id where m.team_id = '${team}' and p.full_name like '${name}%'`);
    const add = (player: string, paise: number, ago: string, n: number) => sql(`insert into payments (team_id, player_id, amount_paise, direction, method, status, paid_at, confirmed_at)
      select '${team}', '${player}', ${paise}, 'in', 'cash', 'confirmed', now() - interval '${ago}', now() from generate_series(1, ${n})`);
    add(who("Amandeep"), 12300, "2 minutes", 1);
    add(who("Neha"), 5000, "1 minute", 70);
    const page = await as("amandeep");
    await page.goto("/payments");
    await expect(page.getByText("₹123", { exact: true }).first()).toBeVisible();
  });
});
