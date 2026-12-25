import { expect, makeTeam, newPerson, openFold, openHistory, rpc, sql, sqlValue, test, uid } from "./helpers";
import jsQR from "jsqr";
import sharp from "sharp";
import type { Page } from "@playwright/test";

/** Under Lights, group 6b (owner, 24 Dec 2026): Team Profile, Collect in four tabs, paying back, and Pay's words for the collector.
 *  How the money works is tested in 04, 07, 08, 26, 30 and 32. */
const idOf = (who: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${who.auth}'`);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const phone = (n: number) => "7" + n + String(Date.now()).slice(-8);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

/** The captain collects; `payer` paid the whole ground fee. */
async function team6b(payer: "captain" | "player") {
  const cap = newPerson("Squad Cap " + uid()), player = newPerson("Squad Player " + uid());
  for (const p of [cap, player]) {
    sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${p.auth}'`);
    await rpc(p, "update_my_profile", { p_full_name: p.name, p_upi_id: p === cap ? "squad.cap@okaxis" : "squad.player@okicici" });
  }
  const name = "Squad XI " + uid();
  const { team, ids } = await makeTeam(cap, name, [player, { name: "Never Logged", phone: phone(1) }]);
  const m = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-1), p_opponent: "Lions", p_venue: "Test Ground", p_players: [idOf(cap), idOf(player)] });
  await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null,
    p_paid_by: idOf(payer === "captain" ? cap : player), p_split_type: "all", p_sharers: [] });
  await rpc(cap, "finalize_match", { p_match: m });
  return { cap, player, team, name, ids };
}

test.describe("Under Lights: Team Profile and Collect", () => {
  test("Team Profile: closed sections, one open at a time, links open the right one, a small Invite", async ({ as }) => {
    const { cap, player, team, name } = await team6b("captain");
    const page = await as(cap);
    await page.goto(`/teams/${team}/players`);
    await expect(page.getByRole("heading", { name: "Team Profile" })).toBeVisible();
    await expect(page.locator("details.fold[open]")).toHaveCount(0);
    await openFold(page, "Add a Player");
    await openFold(page, "Who Collects the Money");
    await expect(page.locator("details.fold[open]")).toHaveCount(1);
    await expect(page.getByText("You collect and approve payments.", { exact: false })).toBeVisible();
    // Only the player who never logged in is invited; his number is masked everywhere on the page.
    const invite = page.getByRole("link", { name: /^Invite on WhatsApp/ });
    await expect(invite).toHaveCount(1);
    await expect(invite).toHaveText("Invite");
    await expect(page.getByTestId("player-row").filter({ hasText: "Never Logged" })).toContainText("Not verified yet");
    await expect(page.locator("main")).not.toContainText(/\d{10}/);
    // "Share the Join Link" on the team page, and a team just made.
    await page.goto("/dashboard");
    await page.goto(`/teams/${team}/players#join-link-title`);
    await expect(page.getByRole("button", { name: "Make a join link" })).toBeVisible();
    await page.goto(`/teams/${team}/players?new=1`);
    await expect(page.getByLabel("Player name")).toBeVisible();

    // A player: the squad only.
    const p = await as(player);
    await p.goto(`/teams/${team}/players`);
    await expect(p.locator("header").getByText(name)).toBeVisible();
    await expect(p.getByTestId("team-sections")).toHaveCount(0);
    await expect(p.locator("main")).not.toContainText("+91");
  });

  test("Collect: nothing to check shows the team money; the tabs; links from other screens", async ({ as }) => {
    const { cap, player, team } = await team6b("captain");
    const page = await as(cap);
    await page.goto(`/teams/${team}/payments`);
    await expect(page.getByText("Team money you're holding")).toBeVisible();
    await expect(page.getByText("Nothing to check")).toBeVisible();
    await expect(page.getByText("Nothing in review")).toBeVisible();
    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    await page.reload();
    await expect(page.getByText("To check, 1 payment")).toBeVisible();
    await expect(page.getByTestId("collect-amount")).toHaveText("₹300");
    await expect(page.getByRole("tab", { name: /^Review/ })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByText("Nothing in review")).toBeVisible();
    await openHistory(page);
    await expect(page.getByTestId("history-item")).toHaveCount(1);
    // The tab stays open after a reload.
    await page.reload();
    await expect(page.getByTestId("history-item").first()).toBeVisible();
    for (const [hash, tab] of [["pay-back", "Pay Back"], ["handover", "Review"], ["record", "Record"]] as const) {
      await page.goto("/dashboard");
      await page.goto(`/teams/${team}/payments#${hash}`); // nobody to hand over: the first tab
      await expect(page.getByRole("tab", { name: new RegExp(`^${tab}`) })).toHaveAttribute("aria-selected", "true");
    }
  });

  test("a payment to check: cash has its own words, the match is named, Approve answers at once, History is under it", async ({ as }) => {
    const { cap, player, team } = await team6b("captain");
    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    const opponent = sqlValue(`select opponent from matches where team_id = '${team}'`);
    const page = await as(cap);
    await page.goto(`/teams/${team}/payments`);
    await expect(page.getByRole("tab")).toHaveText([/^Review/, "Pay Back", "Record"]);
    await expect(page.getByTestId("check-line")).toContainText("Got the cash in hand? Approve it");
    await expect(page.getByText("Cash given to you")).toBeVisible();
    await expect(page.getByText("Look for this in your bank")).toHaveCount(0);
    await expect(page.getByTestId("review-for")).toContainText(`${opponent} match, `);
    await page.getByRole("button", { name: "What is a cash payment In Review?" }).click();
    await expect(page.getByRole("note")).toContainText("approve it only if you have the money");
    await page.keyboard.press("Escape");
    // A slow signal: the button says so at once, and nothing else can be pressed meanwhile.
    let go = () => {};
    const held = new Promise<void>((done) => { go = done; });
    await page.route(/\/payments/, async (route) => { if (route.request().method() === "POST") await held; await route.continue(); });
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("button", { name: "Approving…" })).toBeDisabled();
    await expect(page.locator("[inert]", { hasText: "Not received" })).toHaveCount(1);
    go();
    await expect(page.getByTestId("approved")).toHaveText(/^\s*Approved, \S+ is told$/);
    await expect(page.getByText("Nothing in review")).toBeVisible();
    // It moved to History, on the same tab; an old link to #history still lands there.
    await expect(page.getByRole("region", { name: "History" }).getByTestId("history-item")).toHaveCount(1);
    await page.goto("/dashboard");
    await page.goto(`/teams/${team}/payments#history`);
    await expect(page.getByRole("tab", { name: /^Review/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("history-item")).toBeVisible();
    // A UPI payment he records himself, with the app typed as its details: "Google Pay" once, no "UPI".
    await rpc(cap, "record_payment", { p_team: team, p_player: sqlValue(`select id from profiles where auth_user_id = '${player.auth}'`), p_amount_paise: 100,
      p_direction: "in", p_method: "upi", p_paid_at: new Date().toISOString(), p_note: "Google Pay" });
    await page.reload();
    const recorded = page.getByTestId("history-item").filter({ hasText: "₹1" }).first();
    await expect(recorded).toContainText(/Google Pay, \d/);
    await expect(recorded).not.toContainText("UPI");
    await expect(recorded).not.toContainText(". Google Pay");
  });

  test("paying back: the QR code on screen scans to exactly the right payment, at every size, light and dark", async ({ as }) => {
    const { cap, player, team, name } = await team6b("player"); // the captain's own ₹300 share is in hand; the player is owed ₹300
    const page = await as(cap);
    for (const width of [360, 390, 768]) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme });
        await page.goto("/dashboard");
        await page.goto(`/teams/${team}/payments#pay-back`);
        await page.getByRole("button", { name: "1. Pay ₹300 by UPI" }).click();
        const qr = page.getByTestId("pay-qr");
        const picture = qr.getByRole("img", { name: /^UPI QR code: ₹300 to Squad$/ });
        await expect(picture).toBeVisible();
        await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
        await qr.locator(".ticket-main").evaluate((el) => el.scrollIntoView({ block: "center" })); // clear of the bottom bar
        const { data, info } = await sharp(await qr.locator(".ticket-main").screenshot()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const read = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? "";
        expect(read, `${width} ${colorScheme}`).toBe(await qr.getAttribute("data-upi-link"));
        const pay = new URL(read).searchParams;
        expect([pay.get("pa"), pay.get("am"), pay.get("cu"), pay.get("tn")]).toEqual(["squad.player@okicici", "300.00", "INR", `CricSplit ${name} refund`]);
        expect(pay.get("pn")).toBe(player.name);
        expect(await sideways(page)).toBe(false);
      }
    }
    // Only a QR code: no link that opens a UPI app; the real UPI ID isn't written on the page.
    await expect(page.locator('a[href^="upi:"], a[href^="intent:"]')).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("squad.player@okicici");
    // In the order it's done: QR code, screenshot, mark paid (which waits for the screenshot).
    const top = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())!.y;
    const mark = page.getByRole("button", { name: "2. Mark paid by UPI" });
    expect(await top(page.getByTestId("pay-qr"))).toBeLessThan(await top(page.getByTestId("proof-picker").first()));
    expect(await top(page.getByTestId("proof-picker").first())).toBeLessThan(await top(mark));
    await expect(mark).toBeDisabled();
  });

  test("Pay: the collector who is owed money is told to keep it; other players still see who pays them back", async ({ as }) => {
    const mine = await team6b("captain");
    const page = await as(mine.cap);
    await page.goto(`/teams/${mine.team}/pay`);
    await expect(page.getByText("The team owes you ₹300. You collect the payments, so keep it from what players pay.")).toBeVisible();
    await expect(page.getByText(/will pay you back/)).toHaveCount(0);
    const other = await team6b("player");
    const p = await as(other.player);
    await p.goto(`/teams/${other.team}/pay`);
    await expect(p.getByText("The team owes you ₹300. Squad will pay you back.")).toBeVisible();
  });

  test("no sideways scrolling at 320 and 360 px, with long names", async ({ as }) => {
    const { cap, player, team } = await team6b("captain");
    sql(`update teams set name = 'The Very Long Named Cricket Club Delhi' where id = '${team}'`);
    sql(`update profiles set full_name = 'Venkatanarasimharajuvaripeta Krishnamurthy' where auth_user_id = '${player.auth}'`);
    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "upi", p_app: "gpay", p_utr: String(Date.now()).slice(-12).padStart(12, "4") });
    const page = await as(cap);
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 740 });
      for (const path of [`/teams/${team}/players?new=1`, ...["review", "pay-back", "record", "history"].map((t) => `/teams/${team}/payments#${t}`)]) {
        await page.goto("/privacy");
        await page.goto(path);
        await expect(page.locator("main")).toBeVisible();
        expect(await sideways(page), `${path} at ${width}`).toBe(false);
      }
    }
  });
});
