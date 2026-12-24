import { expect, makeTeam, newPerson, PEOPLE, rpc, sql, sqlValue, test, tokenFor, uid, openFold } from "./helpers";
import { ANON_KEY } from "../stack/keys.mjs";

// The mobile app's API (M1a): /api/v1 routes take the app's Supabase login as
// "Authorization: Bearer <token>", never cookies, and answer in JSON.
const APP_HEADER = { "x-cricsplit-app": "0.1.0 (android)" };

test.describe("mobile app API", () => {
  test("no login, a garbled one or the public key: 401, never a redirect to /login", async ({ request }) => {
    for (const authorization of [undefined, "Bearer nonsense", "Bearer a.b.c", `Bearer ${ANON_KEY}`]) {
      const res = await request.get("/api/v1/me", {
        headers: { ...APP_HEADER, ...(authorization ? { authorization } : {}) }, maxRedirects: 0,
      });
      expect(res.status(), String(authorization)).toBe(401);
      expect(await res.json()).toEqual({ error: "Please log in again." });
    }
  });

  test("with a player's login: who he is", async ({ request }) => {
    const res = await request.get("/api/v1/me", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("rahul")}` } });
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const id = sqlValue("select id from public.profiles where auth_user_id = 'a0000000-0000-0000-0000-000000000003'");
    expect(await res.json()).toEqual({ playerId: id, emailVerify: expect.any(Boolean) });
  });

  test("saving the profile: same checks and messages as the website", async ({ request }) => {
    const p = newPerson(`App Player ${uid()}`);
    const headers = { ...APP_HEADER, authorization: `Bearer ${tokenFor(p)}` };

    const bad = await request.post("/api/v1/profile", { headers, data: { fullName: "Asha", upiId: "not-a-upi" } });
    expect(bad.status()).toBe(400);
    expect(await bad.json()).toEqual({ error: "That UPI ID doesn't look right. It should look like name@okaxis." });

    const noName = await request.post("/api/v1/profile", { headers, data: { fullName: "  " } });
    expect(await noName.json()).toEqual({ error: "Enter your name (up to 80 characters)." });

    const types = await request.post("/api/v1/profile", { headers, data: { fullName: "Asha", playerTypes: ["captain"] } });
    expect(await types.json()).toEqual({ error: "Pick from the player types shown." });

    const notJson = await request.post("/api/v1/profile", { headers: { ...headers, "content-type": "application/json" }, data: "[1,2]" });
    expect(notJson.status()).toBe(400);

    const ok = await request.post("/api/v1/profile", { headers, data: { fullName: "Asha Verma", playerTypes: ["bowler"] } });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    expect(sql(`select full_name, array_to_string(player_types, ',') from public.profiles where auth_user_id = '${p.auth}'`))
      .toBe("Asha Verma\tbowler");
  });

  test("captain adds a player from the app: same checks, and the WhatsApp invite is logged once", async ({ request }) => {
    const { team } = await makeTeam("amandeep", `App XI ${uid()}`);
    const phone = "98" + String(Date.now()).slice(-8);
    const add = (who: "amandeep" | "rahul", data: Record<string, string>) =>
      request.post("/api/v1/teams/players", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor(who)}` }, data });

    expect(await (await add("amandeep", { teamId: team, name: "", phone })).json()).toEqual({ error: "Enter the player's name." });
    const ok = await add("amandeep", { teamId: team, name: "Dev Patel", phone });
    expect(ok.status()).toBe(200);
    const body = await ok.json();
    expect(body.ok).toBe(true);
    expect(sqlValue(`select full_name from public.profiles where id = '${body.playerId}'`)).toBe("Dev Patel");
    await expect.poll(() => sqlValue(`select count(*) from message_log where template = 'team_invite' and team_id = '${team}'`)).toBe("1");

    // Not the captain: the database refuses, with its own words.
    const notCaptain = await add("rahul", { teamId: team, name: "Someone", phone: "9812345678" });
    expect(notCaptain.status()).toBe(400);
    expect((await notCaptain.json()).error).not.toMatch(/violates|syntax/);
  });

  test("approving and 'not received' from the app: same rules as the website, and the player is told", async ({ request }) => {
    const { team } = await makeTeam("amandeep", `Pay XI ${uid()}`, [{ name: "Rahul Sharma", phone: "9000000003" }]);
    const rahul = sqlValue("select id from public.profiles where auth_user_id = 'a0000000-0000-0000-0000-000000000003'");
    const claim = (amount: number) => sqlValue(`insert into payments (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player)
      values ('${team}', '${rahul}', ${amount}, 'in', 'upi', 'gpay', '${String(Date.now()).slice(-7)}${amount}', 'claimed', now(), '${rahul}', true) returning id`);
    const post = (who: "amandeep" | "rahul", path: string, data: Record<string, unknown>) =>
      request.post(`/api/v1/payments/${path}`, { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor(who)}` }, data });

    const first = claim(50000);
    // A player can't approve his own payment: the database refuses, in plain words.
    const own = await post("rahul", "confirm", { paymentId: first });
    expect(own.status()).toBe(400);
    expect((await own.json()).error).not.toMatch(/violates|syntax|permission denied/);

    expect(await (await post("amandeep", "confirm", { paymentId: first })).json()).toEqual({ ok: true });
    expect(sqlValue(`select status from payments where id = '${first}'`)).toBe("confirmed");
    await expect.poll(() => sqlValue(`select count(*) from message_log where template = 'payment_approved' and team_id = '${team}'`)).toBe("1");

    const second = claim(30000);
    expect(await (await post("amandeep", "reject", { paymentId: second, reason: "Not in my account" })).json()).toEqual({ ok: true });
    expect(sql(`select status, not_received from payments where id = '${second}'`)).toBe("rejected\tt");
  });

  test("adjustments from the app: same checks as the website; players are told; taking it back works", async ({ request }) => {
    const { team, ids } = await makeTeam("kabir", `Adj App ${uid()}`, [{ name: PEOPLE.rahul.name, phone: PEOPLE.rahul.phone }]);
    const kabir = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.kabir.auth}'`);
    const match = await rpc<string>("kabir", "create_match", { p_team: team, p_match_date: new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10),
      p_opponent: "Old Rivals", p_venue: "Test Ground", p_players: [kabir, ids[PEOPLE.rahul.name]] });
    await rpc("kabir", "save_expense", { p_expense: null, p_match: match, p_amount_paise: 100000, p_category: "ground", p_description: null, p_paid_by: kabir, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: match });
    sql(`update matches set first_finalized_at = now() - interval '20 days', finalized_at = now() - interval '20 days', archived_at = now() where id = '${match}'`);
    const post = (path: string, data: Record<string, unknown>) =>
      request.post(`/api/v1/adjustments${path}`, { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("kabir")}` }, data });
    const base = { matchId: match, kind: "extra", category: "balls", reason: "Balls, forgot to add", paidBy: kabir, players: null, confirmBig: false };

    expect(await (await post("", { ...base, amount: "12.50" })).json()).toEqual({ error: "Use whole rupees." });
    expect(await (await post("", { ...base, amount: "400" })).json()).toEqual({ ok: true });
    const adj = sqlValue(`select id from match_adjustments where match_id = '${match}'`);
    // Rahul is told (never the captain who added it).
    await expect.poll(() => sqlValue(`select count(*) from message_log where template = 'amount_changed' and match_id = '${match}'`)).toBe("1");

    // A small extra cost counts straight away, so it can't be cancelled, only taken back.
    expect((await (await post("/close", { adjustmentId: adj, how: "cancel", note: "Added it twice" })).json()).error).toContain("This was a mistake");
    expect(await (await post("/close", { adjustmentId: adj, how: "mistake", note: "Added it twice" })).json()).toEqual({ ok: true });
    expect(sqlValue(`select status from match_adjustments where id = '${adj}'`)).toBe("corrected");
  });

  test("admin sets the app versions; anyone can read them", async ({ as, request }) => {
    const admin = await as("admin");
    await admin.goto("/admin/switches");
    await openFold(admin, "Mobile App Versions");
    const android = admin.getByRole("list", { name: "Mobile app versions" }).getByRole("listitem").first();
    await android.getByLabel("Oldest allowed").fill("2.0.0");
    await android.getByLabel("Latest").fill("1.0.0");
    await android.getByRole("button", { name: "Save Android" }).click();
    await expect(android.getByText("The oldest allowed version can't be newer than the latest version.")).toBeVisible();
    // The form starts again from the saved values after a refused save.
    await android.getByLabel("Oldest allowed").fill("2.0.0");
    await android.getByLabel("Latest").fill("2.1.0");
    await android.getByLabel("Update link (optional)").fill("https://expo.dev/artifacts/eas/e2e.apk");
    await android.getByRole("button", { name: "Save Android" }).click();
    await expect(android.getByText("Saved. Apps check this when they start.")).toBeVisible();

    // Logged out, the way the app reads it when it starts.
    const res = await request.get("http://localhost:54321/rest/v1/app_config?select=platform,min_supported_version,latest_version,update_url&platform=eq.android",
      { headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}` } });
    expect(await res.json()).toEqual([
      { platform: "android", min_supported_version: "2.0.0", latest_version: "2.1.0", update_url: "https://expo.dev/artifacts/eas/e2e.apk" },
    ]);
    await admin.goto("/admin/activity");
    await expect(admin.getByText("Admin set the Android app versions (oldest allowed 2.0.0, latest 2.1.0)")).toBeVisible();
    sql("update public.app_config set min_supported_version = '0.0.0', latest_version = '0.0.0', update_url = null where platform = 'android'");
  });
});

test.describe("mobile app API: admin", () => {
  const finalized = () => sqlValue(`select m.id from matches m join teams t on t.id = m.team_id
    where t.name = 'Office XI' and m.status = 'finalized' order by m.match_date desc limit 1`);

  test("the admin gets the match PDF as base64; captains are refused", async ({ request }) => {
    const match = finalized();
    sql(`update auth.users set last_sign_in_at = now() where id = '${PEOPLE.admin.auth}'`);
    const res = await request.post("/api/v1/admin/statement", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("admin")}` }, data: { matchId: match } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.name).toMatch(/^CricSplit-CS-\d{4}-\d{5}-Office-XI-.*\.pdf$/);
    expect(Buffer.from(body.base64, "base64").subarray(0, 5).toString()).toBe("%PDF-");

    const captain = await request.post("/api/v1/admin/statement", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("amandeep")}` }, data: { matchId: match } });
    expect(captain.status()).toBe(400);
    expect((await captain.json()).error).toBeTruthy();
  });

  test("send due reminders: admin only", async ({ request }) => {
    sql(`update auth.users set last_sign_in_at = now() where id = '${PEOPLE.admin.auth}'`);
    const ok = await request.post("/api/v1/admin/reminders", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("admin")}` }, data: {} });
    expect(ok.status()).toBe(200);
    const no = await request.post("/api/v1/admin/reminders", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("rahul")}` }, data: {} });
    expect(no.status()).toBe(400);
    expect(await no.json()).toEqual({ error: "Admins only." });
  });
});
