import { createHmac } from "node:crypto";
import { confirm, expect, makeTeam, PEOPLE, press, rpc, sqlValue, test, uid } from "./helpers";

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
    await cap.getByLabel("Player name").fill("New Face");
    await cap.getByLabel("Mobile number").fill("98123" + String(Date.now()).slice(-5));
    await press(cap, "Add to team");
    await expect.poll(() => lastLog("team_invite", team)).toBe("skipped|WhatsApp isn't set up here");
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
    await confirm(cap, /Finalize and share dues/, "Finalize");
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
