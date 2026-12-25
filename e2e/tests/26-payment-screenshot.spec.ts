import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, makeTeam, newPerson, openTab, openHistory, PEOPLE, press, rpc, sql, sqlValue, submitButton, test, tokenFor, toStep2, uid } from "./helpers";

/**
 * Section T: payment screenshot on the Pay page. The player adds the screenshot from his UPI
 * app (or the UTR if he can't); the captain/treasurer sees it next to Approve; the admin only
 * in a dispute that shared it.
 */

/** A phone-sized PNG, different every time (the same picture can't prove two payments). */
async function screenshot(): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const c = () => Math.floor(Math.random() * 256);
  const buffer = await sharp({ create: { width: 720, height: 1480, channels: 3, background: { r: c(), g: c(), b: c() } } })
    .composite([{ input: Buffer.from(`<svg width="720" height="200"><text x="40" y="120" font-size="64">UTR ${Date.now()}</text></svg>`), top: 300, left: 0 }])
    .png().toBuffer();
  return { name: "Screenshot_upi.png", mimeType: "image/png", buffer };
}

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const howPaid = (page: Page, name: string) => page.getByRole("radiogroup", { name: "How did you pay?" }).getByRole("radio", { name });

/** Amandeep's team with a finalized ₹600 match split between him and a brand-new player (owes ₹300). */
async function teamWithPlayer() {
  const player = newPerson(`Proof Player ${uid()}`);
  const { team, ids } = await makeTeam("amandeep", "Proof Test " + uid(), [{ name: player.name, phone: player.phone }]);
  const me = pid(PEOPLE.amandeep.auth);
  const m = await rpc<string>("amandeep", "create_match", {
    p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Proof FC", p_venue: "Test Ground",
    p_players: [me, ids[player.name]],
  });
  await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
  await rpc("amandeep", "finalize_match", { p_match: m });
  return { team, player };
}

const proofOf = (team: string) =>
  sql(`select coalesce(proof_path, '-') || '|' || proof_changes || '|' || coalesce(utr, '-') from payments where team_id = '${team}' and direction = 'in' order by created_at`);

async function addScreenshot(page: Page) {
  await page.getByTestId("proof-input").first().setInputFiles(await screenshot());
  await expect(page.getByTestId("proof-done")).toBeVisible();
}

test.describe("Payment screenshot (section T)", () => {
  test("player adds a screenshot, changes and removes it; the captain sees it next to Approve", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    // Cash: no screenshot.
    await toStep2(page);
    await howPaid(page, "Cash").click();
    await expect(page.getByRole("button", { name: "Add payment screenshot" })).toHaveCount(0);
    await howPaid(page, "Google Pay").click();
    await expect(page.getByText("The screenshot from your UPI app after paying. It shows the amount and the UTR.")).toBeVisible();
    const submit = submitButton(page);
    await expect(submit).toBeDisabled();

    // Not a PNG or JPG (whatever its name): refused on the phone, nothing uploaded.
    await page.getByTestId("proof-input").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("GIF89a not really") });
    await expect(page.getByText("Pick a PNG or JPG screenshot.")).toBeVisible();

    // Add, then change, then remove: removing opens the UTR box.
    await addScreenshot(page);
    await expect(submit).toBeEnabled();
    expect(sqlValue(`select count(*) from payment_proof_files where team_id = '${team}'`)).toBe("1");
    await page.getByTestId("proof-input").setInputFiles(await screenshot());
    await expect.poll(() => sqlValue(`select count(*) from payment_proof_files where team_id = '${team}' and delete_marked_at is null`)).toBe("1");
    await page.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByLabel("UPI reference (UTR)")).toBeVisible();
    await expect(submit).toBeDisabled();
    await expect.poll(() => sqlValue(`select count(*) from payment_proof_files where team_id = '${team}' and delete_marked_at is null`)).toBe("0");

    // The file that reaches storage is the server's clean JPG, not what the phone sent.
    await addScreenshot(page);
    await press(page, /^Submit .*for review$/);
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    const [path, changes] = proofOf(team).split("|");
    expect(path).toMatch(new RegExp(`^${team}/[0-9a-f-]{36}/[0-9a-f]{32}\\.jpg$`));
    expect(changes).toBe("0");
    const meta = await sharp(`e2e/.run/storage/payment-proofs/${path}`).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(1600);
    expect(meta.exif).toBeUndefined();

    // His own screenshot, under his payment.
    await expect(page.getByTestId("my-proof").getByRole("button", { name: "View screenshot" })).toBeVisible();

    // The captain: the bell says a screenshot was added; a thumbnail next to Approve, full screen on tap.
    const capId = pid(PEOPLE.amandeep.auth);
    expect(sqlValue(`select body from notifications where player_id = '${capId}' and kind = 'payment_to_approve' order by created_at desc limit 1`))
      .toMatch(/paid ₹300 to Proof Test \w+ \(screenshot added\)\. Check it arrived/);
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    const card = cap.getByRole("list", { name: "Payments to check" }).getByRole("listitem").first();
    await expect(card.getByTestId("proof-thumb")).toBeVisible();
    await card.getByTestId("proof-thumb").click();
    const full = cap.getByTestId("proof-full");
    await expect(full.getByRole("img", { name: "Payment screenshot" })).toBeVisible();
    expect(await full.getByRole("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await full.getByRole("button", { name: "Close" }).click();
    await expect(full).toHaveCount(0);

    // Someone else in the team (not a manager) can't get a link to it.
    expect(await rpc(player, "payment_proof_paths", { p_payments: [sqlValue(`select id from payments where team_id = '${team}' and direction = 'in'`)] }))
      .toHaveLength(1);
    expect(await rpc("rahul", "payment_proof_paths", { p_payments: [sqlValue(`select id from payments where team_id = '${team}' and direction = 'in'`)] }))
      .toHaveLength(0);

    // Approved: no more changes; History offers "View screenshot".
    await press(cap, "Approve");
    await expect(cap.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await openHistory(cap);
    await expect(cap.getByTestId("proof-link").first()).toBeVisible();
    await page.goto("/payments");
    await expect(page.getByTestId("my-proof").first().getByRole("button", { name: /screenshot/ })).toHaveText("View screenshot");
  });

  test("UTR only works; he adds a screenshot later and changes it while In Review", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await toStep2(page);
    await howPaid(page, "PhonePe").click();
    await page.getByRole("button", { name: "Can't upload? Enter the UTR instead" }).click();
    const code = String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 900) + 100);
    await page.getByLabel("UPI reference (UTR)").fill(code);
    await press(page, /^Submit .*for review$/);
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    expect(proofOf(team)).toBe(`-|0|${code}`);

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await expect(cap.getByTestId("no-proof")).toHaveText("No screenshot");

    // Added later from his Payments: not a change. Then a change: the captain sees it.
    await page.goto("/payments");
    await page.getByTestId("my-proof").first().getByTestId("proof-input").setInputFiles(await screenshot());
    await expect(page.getByTestId("my-proof").first().getByRole("button", { name: "Change screenshot" })).toBeVisible();
    expect(proofOf(team)).toMatch(new RegExp(`\\|0\\|${code}$`));
    await page.getByTestId("my-proof").first().getByTestId("proof-input").setInputFiles(await screenshot());
    await expect.poll(() => proofOf(team).split("|")[1]).toBe("1");
    await cap.reload();
    await expect(cap.getByText(/Screenshot changed/)).toBeVisible();
  });

  test("a dispute can let the admin see the screenshot: logged, and the player is told", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await toStep2(page);
    await howPaid(page, "Google Pay").click();
    await addScreenshot(page);
    await press(page, /^Submit .*for review$/);
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    const payment = sqlValue(`select id from payments where team_id = '${team}' and direction = 'in'`);

    await page.goto(`/report?payment=${payment}`);
    await page.getByLabel("I paid, but it isn't counted").check();
    await page.getByLabel(/Let the CricSplit admin see the payment screenshot/).check();
    await press(page, "Send to CricSplit");
    await expect(page).toHaveURL(/\/profile\/reports\?sent=1/);

    const admin = await as("admin");
    await admin.goto("/admin/reports");
    const card = admin.locator("[data-admin-report]", { hasText: player.name });
    await card.getByRole("button", { name: "Open payment screenshot" }).click();
    await expect(admin.getByTestId("proof-full").getByRole("img", { name: "Payment screenshot" })).toBeVisible();
    expect(sqlValue(`select count(*) from payment_proof_views where payment_id = '${payment}'`)).toBe("1");
    expect(sqlValue(`select body from notifications where player_id = '${pid(player.auth)}' and kind = 'proof_viewed'`))
      .toMatch(/^The admin viewed the payment screenshot for your dispute \(₹300, /);
  });

  test("uploads go only through CricSplit's server, for logged-in players of that team", async () => {
    const { team, player } = await teamWithPlayer();
    const shot = await screenshot();
    const form = (t: string) => {
      const f = new FormData();
      f.set("file", new Blob([new Uint8Array(shot.buffer)], { type: "image/png" }), "s.png");
      f.set("team", t);
      f.set("hash", "a".repeat(64));
      return f;
    };
    // The app's API needs a login.
    expect((await fetch("http://localhost:3100/api/v1/payments/screenshot", { method: "POST", body: form(team) })).status).toBe(401);
    // Another team's member can't upload into this team.
    const res = await fetch("http://localhost:3100/api/v1/payments/screenshot", {
      method: "POST", body: form(team), headers: { authorization: `Bearer ${tokenFor("rahul")}` },
    });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/not in this team/i);
    // Nobody can write to the bucket directly, even logged in.
    const direct = await fetch(`http://localhost:54321/storage/v1/object/payment-proofs/${team}/${pid(player.auth)}/${"b".repeat(32)}.jpg`, {
      method: "POST", body: new Uint8Array(shot.buffer), headers: { authorization: `Bearer ${tokenFor(player)}`, "content-type": "image/jpeg" },
    });
    expect(direct.ok).toBe(false);
    expect(sqlValue(`select count(*) from storage.objects where bucket_id = 'payment-proofs' and name like '${team}/%'`)).toBe("0");
  });

  test("the website's upload refuses a request with no Origin or another site's (code review finding 4)", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    const page = await as(player);
    await page.goto("/dashboard");
    const shot = await screenshot();
    const multipart = { file: { name: "s.png", mimeType: "image/png", buffer: shot.buffer }, team, hash: "a".repeat(64) };
    // Logged in (the page's cookies go with it), but sent by a script, not a CricSplit page: no Origin.
    expect((await page.request.post("/api/payments/screenshot", { multipart })).status()).toBe(403);
    expect((await page.request.post("/api/payments/screenshot", { multipart, headers: { origin: "https://evil.example" } })).status()).toBe(403);
    expect(sqlValue(`select count(*) from storage.objects where bucket_id = 'payment-proofs' and name like '${team}/%'`)).toBe("0");
  });

  test("the nightly run deletes screenshots 30 days after approval", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await toStep2(page);
    await howPaid(page, "Google Pay").click();
    await addScreenshot(page);
    await press(page, /^Submit .*for review$/);
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    const payment = sqlValue(`select id from payments where team_id = '${team}' and direction = 'in'`);
    const path = sqlValue(`select proof_path from payments where id = '${payment}'`);
    await rpc("amandeep", "confirm_payment", { p_payment: payment });
    sql(`update payments set confirmed_at = now() - interval '31 days' where id = '${payment}'`);
    const secret = sqlValue("select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key'");
    const run = await fetch("http://localhost:3100/api/cron/reminders", { headers: { authorization: `Bearer ${secret}` } });
    expect(run.status).toBe(200);
    expect((await run.json()).proofsDeleted).toBeGreaterThanOrEqual(1);
    expect(sqlValue(`select proof_deleted_at is not null from payments where id = '${payment}'`)).toBe("t");
    expect(sqlValue(`select count(*) from storage.objects where name = '${path}'`)).toBe("0");
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openHistory(cap);
    await expect(cap.getByText("Screenshot deleted after 30 days")).toBeVisible();
  });
});

test.describe("Recording a payment with the player's screenshot (section T2)", () => {
  test("the captain records UPI with a screenshot; check box; the player sees it, on the match too", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    const playerId = pid(player.auth);
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Record");
    const form = cap.locator("form", { has: cap.locator("button", { hasText: "Record payment" }) });
    await form.getByRole("radio", { name: "UPI" }).click();
    await expect(form.getByText("Pick the player first to add their payment screenshot (optional).")).toBeVisible();
    await form.getByLabel("Player", { exact: true }).selectOption(playerId);
    await form.getByLabel("Amount", { exact: true }).fill("300");
    await form.getByTestId("proof-input").setInputFiles(await screenshot());
    await expect(form.getByTestId("proof-done")).toBeVisible();
    expect(sqlValue(`select uploaded_by = '${pid(PEOPLE.amandeep.auth)}' and player_id = '${playerId}' from payment_proof_files where team_id = '${team}'`)).toBe("t");
    await press(cap, "Record payment");
    const box = cap.getByTestId("confirm-box");
    await expect(box).toContainText(`₹300 from ${player.name}, paid by UPI, screenshot added.`);
    await expect(box).toContainText("approved straight away");
    await press(cap, "Yes, record it");
    await expect(cap.getByText("Payment recorded.")).toBeVisible();
    expect(proofOf(team)).toMatch(/^[0-9a-f-]+\/[0-9a-f-]+\/[0-9a-f]{32}\.jpg\|0\|-$/);
    expect(sqlValue(`select status from payments where team_id = '${team}' and direction = 'in'`)).toBe("confirmed");
    // History: View screenshot for the captain.
    await cap.reload();
    await openHistory(cap);
    await expect(cap.getByTestId("proof-link").first()).toBeVisible();

    // The player: View screenshot under his payment (no Change: it's approved), and on the match.
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    const mine = page.getByTestId("my-proof").first();
    await expect(mine.getByRole("button", { name: "View screenshot" })).toBeVisible();
    await expect(mine.getByRole("button", { name: /Change|Add/ })).toHaveCount(0);
    const match = sqlValue(`select id from matches where team_id = '${team}'`);
    await page.goto(`/matches/${match}#squad`);
    await expect(page.getByTestId(`owes-${playerId}`).getByTestId("match-proof")).toBeVisible();
    await page.getByTestId(`owes-${playerId}`).getByRole("button", { name: "View screenshot" }).click();
    await expect(page.getByTestId("proof-full").getByRole("img", { name: "Payment screenshot" })).toBeVisible();
    // The captain sees it on the match too; someone else in the team never does.
    await cap.goto(`/matches/${match}`);
    await expect(cap.getByTestId(`owes-${playerId}`).getByTestId("match-proof")).toBeVisible();
    expect(await rpc("rahul", "match_proofs", { p_match: match })).toEqual([]);
  });

  test("the check box warns when the same amount is already In Review", async ({ as }) => {
    const { team, player } = await teamWithPlayer();
    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Record");
    const form = cap.locator("form", { has: cap.locator("button", { hasText: "Record payment" }) });
    await form.getByLabel("Player", { exact: true }).selectOption(pid(player.auth));
    await form.getByLabel("Amount", { exact: true }).fill("300");
    await press(cap, "Record payment");
    await expect(cap.getByTestId("confirm-box").getByRole("note"))
      .toHaveText(`${player.name.split(" ")[0]} already submitted ₹300 that's waiting for approval. If it's the same money, go back and approve that one instead.`);
    await press(cap, "Go back");
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("1");
  });
});

test.describe("Record a payment: For which match? (section T3, option A)", () => {
  test("picking a match narrows the players, fills what's left, and the check box says where it counts", async ({ as }) => {
    const { team, player } = await teamWithPlayer(); // ₹300 owed for Proof FC (today)
    const me = pid(PEOPLE.amandeep.auth);
    const playerId = pid(player.auth);
    // An older match he also owes ₹100 for.
    const older = await rpc<string>("amandeep", "create_match", {
      p_team: team, p_match_date: "2026-11-20", p_opponent: "Older FC", p_venue: "Test Ground", p_players: [me, playerId],
    });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: older, p_amount_paise: 20000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: older });
    const newer = sqlValue(`select id from matches where team_id = '${team}' and opponent = 'Proof FC'`);

    const cap = await as("amandeep");
    await cap.goto(`/teams/${team}/payments`);
    await openTab(cap, "Record");
    const form = cap.locator("form", { has: cap.locator("button", { hasText: "Record payment" }) });
    const pick = form.getByLabel("For which match?");
    await expect(pick.locator("option")).toHaveText([
      "Any match (clears the oldest first)", /^vs Proof FC, \d+ \w{3} | ₹300 left \(1 player\)$/, "vs Older FC, 20 Nov | ₹100 left (1 player)",
    ]);
    await pick.selectOption(newer);
    await form.getByLabel("Player", { exact: true }).selectOption(playerId);
    await expect(form.getByLabel("Player", { exact: true }).locator("option:checked")).toHaveText(`${player.name}, owes ₹300 for this match`);
    await expect(form.getByLabel("Amount", { exact: true })).toHaveValue("300");
    await press(cap, "Record payment");
    const box = cap.getByTestId("confirm-box");
    // Oldest first: ₹100 for Older FC, ₹200 for Proof FC, and a heads-up.
    await expect(box.getByTestId("counts-for")).toHaveText(/^Counts for: vs Older FC, 20 Nov \(₹100\), vs Proof FC, \d+ \w{3} \(₹200\)\.$/);
    await expect(box.getByRole("note")).toHaveText(
      new RegExp(`^${player.name.split(" ")[0]} also owes for older matches, so this clears vs Older FC, 20 Nov first\\. vs Proof FC, \\d+ \\w{3} will still show ₹100 left\\.$`));
    await press(cap, "Go back");
    // ₹400 clears both, nothing extra.
    await form.getByLabel("Amount", { exact: true }).fill("400");
    await press(cap, "Record payment");
    await expect(box.getByRole("note")).toHaveCount(0);
    await press(cap, "Yes, record it");
    await expect(cap.getByText("Payment recorded.")).toBeVisible();
    expect(sqlValue(`select net_paise from balances_for('${team}', '${playerId}')`)).toBe("0");
    // Nothing left to pick a match for.
    await cap.reload();
    await expect(form.getByLabel("For which match?")).toHaveCount(0);
  });
});
