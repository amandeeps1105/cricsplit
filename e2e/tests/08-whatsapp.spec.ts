import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import sharp from "sharp";
import { confirm, expect, makeTeam, openFold, openTab, PEOPLE, press, rpc, sqlValue, test, uid } from "./helpers";

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const lastLog = (template: string, team: string) =>
  sqlValue(`select status || '|' || coalesce(detail, '') from message_log where template = '${template}' and team_id = '${team}' order by id desc limit 1`);

// WhatsApp isn't set up in tests, so every message is logged as "skipped" and nothing is sent.
test.describe("WhatsApp messages", () => {
  test("approving a payment and adding a new player each queue a message", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "WA Team " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = pid(PEOPLE.amandeep.auth);
    const m = await rpc<string>("amandeep", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Msg XI", p_venue: "Test Ground", p_players: [me, ids["Rahul Sharma"]],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });
    await rpc("rahul", "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "upi", p_app: "phonepe", p_utr: String(Date.now()).slice(-9) + "321" });

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await press(cap, "Approve");
    await expect.poll(() => lastLog("payment_approved", team)).toBe("skipped|WhatsApp isn't set up here");

    await cap.goto(`/teams/${team}/players`);
    await openFold(cap, "Add a Player");
    await cap.getByLabel("Player name").fill("New Face");
    await cap.getByLabel("Mobile number").fill("98123" + String(Date.now()).slice(-5));
    await press(cap, "Add to team");
    await expect.poll(() => lastLog("team_invite", team)).toBe("skipped|WhatsApp isn't set up here");
  });

  test("recording a payment, and paying a player back (cash, or UPI with the required screenshot), each queue a message", async ({ as }) => {
    const me = pid(PEOPLE.amandeep.auth);
    const today = new Date().toISOString().slice(0, 10);
    // Money in: Rahul owes ₹300; the captain records it in cash.
    const one = await makeTeam("amandeep", "Rec Team " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const m1 = await rpc<string>("amandeep", "create_match", {
      p_team: one.team, p_match_date: today, p_opponent: "Rec XI", p_venue: "Test Ground", p_players: [me, one.ids["Rahul Sharma"]],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m1, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m1 });
    const cap = await as("amandeep");
    await cap.goto(`/teams/${one.team}/payments`);
    await openTab(cap, "Record");
    const form = cap.locator("form", { has: cap.getByRole("button", { name: "Record payment" }) });
    await form.getByLabel("Player", { exact: true }).selectOption(one.ids["Rahul Sharma"]);
    await form.getByLabel("Amount", { exact: true }).fill("300");
    await press(cap, "Record payment");
    await press(cap, "Yes, record it");
    await expect(cap.getByText("Payment recorded.")).toBeVisible();
    await expect.poll(() => lastLog("payment_recorded", one.team)).toBe("skipped|WhatsApp isn't set up here");

    // Money out: Rahul paid the ₹900 ground for three, so the team owes him ₹600. The captain's own ₹300 share is
    // all the team money in hand (Sam hasn't paid). UPI needs the screenshot first.
    const two = await makeTeam("amandeep", "Back Team " + uid(), [
      { name: "Rahul Sharma", phone: PEOPLE.rahul.phone }, { name: "Sam Later", phone: "98" + String(Date.now()).slice(-8) },
    ]);
    const rahul = two.ids["Rahul Sharma"];
    const m2 = await rpc<string>("amandeep", "create_match", {
      p_team: two.team, p_match_date: today, p_opponent: "Back XI", p_venue: "Test Ground", p_players: [me, rahul, two.ids["Sam Later"]],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m2, p_amount_paise: 90000, p_category: "ground", p_description: null, p_paid_by: rahul, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m2 });
    // Nobody has paid in yet, so Pay back waits (11 Dec 2026): greyed on the team page, and on Payments
    // it says what's in hand; "Pay from my own pocket" settles early on purpose.
    await cap.goto(`/teams/${two.team}`);
    await cap.getByRole("tab", { name: /Dues/ }).click();
    await expect(cap.getByTestId("payback-later")).toBeVisible();
    await cap.goto(`/teams/${two.team}/payments`);
    await openTab(cap, "Pay Back");
    const waiting = cap.getByTestId("payback-waiting");
    await expect(waiting).toContainText("Team money in hand: ₹300 of the ₹600 needed. Pay back once the others pay.");
    await expect(waiting.getByRole("button", { name: "Pay back" })).toBeDisabled();
    await waiting.getByRole("button", { name: "Pay from my own pocket" }).click();
    await expect(waiting).toContainText("Pay Rahul ₹600 from your own money now? The team pays you back as players pay.");
    await waiting.getByRole("button", { name: "Yes, pay now" }).click();
    const upi = cap.getByRole("button", { name: /Mark paid by UPI$/ });
    await expect(upi).toBeDisabled();
    await expect(cap.getByTestId("payback-screenshot-hint").first()).toHaveText("Needed to mark it paid by UPI. It will also be sent to Rahul on WhatsApp.");
    const c = () => Math.floor(Math.random() * 256);
    const buffer = await sharp({ create: { width: 720, height: 1480, channels: 3, background: { r: c(), g: c(), b: c() } } }).png().toBuffer();
    await cap.getByTestId("proof-input").first().setInputFiles({ name: "Screenshot_upi.png", mimeType: "image/png", buffer });
    await expect(cap.getByTestId("proof-done").first()).toBeVisible();
    await expect(upi).toBeEnabled();
    await upi.click();
    await expect(cap.getByTestId("confirm-box")).toContainText("screenshot added (it goes to Rahul on WhatsApp)");
    await press(cap, "Yes, record it");
    await expect(cap.getByText(/paid back\./).first()).toBeVisible();
    await expect.poll(() => lastLog("money_sent_screenshot", two.team)).toBe("skipped|WhatsApp isn't set up here");
    // Recorded without a screenshot (say from an old app): the database refuses it.
    await expect(rpc("amandeep", "record_payment", {
      p_team: two.team, p_player: rahul, p_amount_paise: 100, p_direction: "out", p_method: "upi", p_paid_at: new Date().toISOString(),
    })).rejects.toThrow(/screenshot of the UPI payment/);
  });

  test("finalizing tells a player the team owes for this match (he paid upfront), never the collector", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "Owed Msg " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = pid(PEOPLE.amandeep.auth);
    const m = await rpc<string>("amandeep", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Owed XI", p_venue: "Test Ground", p_players: [me, ids["Rahul Sharma"]],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: ids["Rahul Sharma"], p_split_type: "all", p_sharers: [] });
    const cap = await as("amandeep");
    await cap.goto(`/matches/${m}`);
    await confirm(cap, "Slide to Share Dues", "Finalize");
    await expect(cap).toHaveURL(/finalized=1/);
    await expect.poll(() => sqlValue(`select string_agg(status || ':' || amount_paise, ',') from message_log
                                      where template = 'match_owed' and match_id = '${m}'`)).toBe("skipped:30000");
    expect(sqlValue(`select player_id from message_log where template = 'match_owed' and match_id = '${m}'`)).toBe(ids["Rahul Sharma"]);
    expect(sqlValue(`select count(*) from message_log where match_id = '${m}' and player_id = '${me}'`)).toBe("0");
  });

  test("finalizing a match sends each player who owes his QR code (paying by QR)", async ({ as, request }) => {
    const { team, ids } = await makeTeam("amandeep", "QR Team " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = pid(PEOPLE.amandeep.auth);
    const m = await rpc<string>("amandeep", "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "QR XI", p_venue: "Test Ground", p_players: [me, ids["Rahul Sharma"]],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 54600, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    const cap = await as("amandeep");
    await cap.goto(`/matches/${m}`);
    await confirm(cap, "Slide to Share Dues", "Finalize");
    await expect(cap).toHaveURL(/finalized=1/);
    // Rahul (logged in, owes ₹273) is messaged; the captain, who collects, is not.
    await expect.poll(() => sqlValue(`select string_agg(status || ':' || amount_paise, ',') from message_log
                                      where template = 'match_due' and match_id = '${m}'`)).toBe("skipped:27300");
    expect(sqlValue(`select player_id from message_log where template = 'match_due' and match_id = '${m}'`)).toBe(ids["Rahul Sharma"]);
    // The QR image address only answers for a signed token: then a wide PNG (fits WhatsApp's picture strip).
    expect((await request.get("/api/qr/made-up.token.png")).status()).toBe(404);
    const secret = sqlValue("select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key'");
    const key = createHmac("sha256", secret).update("cricsplit:pay-qr:v1").digest();
    const body = Buffer.from(JSON.stringify({ u: "amandeep@okhdfc", n: "Amandeep Singh", a: 27300, t: "CS-ABC123 QR XI", e: Date.now() + 60_000 })).toString("base64url");
    const res = await request.get(`/api/qr/${body}.${createHmac("sha256", key).update(body).digest("base64url")}.png`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    const png = await res.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 628]);
    // New links (code review finding 6, 18 Dec 2026) are encrypted: "q2.<iv + details + seal>", no UPI ID readable.
    const sealKey = createHmac("sha256", secret).update("cricsplit:pay-qr:v2-seal").digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", sealKey, iv);
    const plain = Buffer.from(JSON.stringify({ u: "amandeep@okhdfc", n: "Amandeep Singh", a: 27300, t: "CS-ABC123 QR XI", e: Date.now() + 60_000 }));
    const sealed = Buffer.concat([iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
    const sealedRes = await request.get(`/api/qr/q2.${sealed.toString("base64url")}.png`);
    expect(sealedRes.status()).toBe(200);
    expect(sealedRes.headers()["content-type"]).toBe("image/png");
    sealed[20] ^= 1; // changed: refused
    expect((await request.get(`/api/qr/q2.${sealed.toString("base64url")}.png`)).status()).toBe(404);
  });

  test("the captain switches automatic reminders off and on", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Quiet XI " + uid());
    const cap = await as("kabir");
    await cap.goto(`/teams/${team}/players`);
    const sw = cap.getByRole("switch", { name: "Remind players who owe" });
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false");
    expect(sqlValue(`select auto_reminders from teams where id = '${team}'`)).toBe("f");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    // Players can't see the switch.
    const rahul = await as("rahul");
    await rahul.goto(`/teams/${sqlValue("select id from teams where name = 'Office XI'")}/players`);
    await expect(rahul.getByRole("switch", { name: "Remind players who owe" })).toHaveCount(0);
  });

  test("the admin sees every message and can send due reminders now", async ({ as }) => {
    const admin = await as("admin");
    await admin.goto("/admin/messages");
    await press(admin, "Send due reminders now");
    await expect(admin.getByText("Done. Any reminders that were due are listed below.")).toBeVisible();
    await expect(admin.getByRole("list", { name: "WhatsApp messages" }).getByRole("listitem").first()).toBeVisible();
    expect((await (await as("rahul")).goto("/admin/messages"))?.status()).toBe(404);
    // The daily run's address refuses anyone without the secret.
    expect((await fetch("http://localhost:3100/api/cron/reminders")).status).toBe(401);
    expect((await fetch("http://localhost:3100/api/cron/reminders", { headers: { authorization: "Bearer guess" } })).status).toBe(401);
  });
});
