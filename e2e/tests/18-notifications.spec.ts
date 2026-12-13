import { expect, newPerson, press, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Announcements from other tests count as "seen" by this player (in the database, as the bell
 *  and the list both ask since 13 Dec 2026), so counts here are notifications only. */
const announcementsSeen = (playerId: string) =>
  sql(`update profiles set announcements_seen_at = '2999-01-01' where id = '${playerId}'`);

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const today = () => new Date().toISOString().slice(0, 10);
const utr = () => String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 900) + 100);

/** A fresh captain and player (so counts start at zero), a finalized match, and the player's payment approved. */
async function setUp() {
  const cap = newPerson("Bell Captain");
  const player = newPerson("Bella Player");
  sql(`update profiles set history_consent_at = now() where auth_user_id in ('${cap.auth}', '${player.auth}')`);
  await rpc(cap, "update_my_profile", { p_full_name: "Bell Captain", p_upi_id: "bellcap@okaxis" });
  const team = await rpc<string>(cap, "create_team", { p_name: "Bell Team " + uid() });
  const playerId = await rpc<string>(cap, "add_player", { p_team: team, p_full_name: "Bella Player", p_phone: player.phone.replace(/^91/, "") });
  const capId = pid(cap.auth);
  const m = await rpc<string>(cap, "create_match", {
    p_team: team, p_match_date: today(), p_opponent: "Ring XI", p_venue: "Test Ground", p_players: [capId, playerId],
  });
  await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: capId, p_split_type: "all", p_sharers: [] });
  await rpc(cap, "finalize_match", { p_match: m });
  const pay = await rpc<string>(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "upi", p_app: "gpay", p_utr: utr() });
  await rpc(cap, "confirm_payment", { p_payment: pay });
  return { cap, player, playerId, team };
}

test.describe("Notifications", () => {
  test("a new announcement sits at the top until it's seen, then joins Earlier by date", async ({ as }) => {
    const { player } = await setUp();
    const title = "News " + uid();
    sql(`insert into announcements (title, body, place, ended_at) values ('${title}', 'Android app soon.', 'home', now())`);
    const page = await as(player);
    await page.goto("/notifications");
    const first = page.locator("main section").first();
    await expect(first.getByRole("heading", { name: "From CricSplit" })).toBeVisible();
    await expect(first.getByTestId("announcement").filter({ hasText: title })).toHaveAttribute("data-seen", "0");
    // Opening the page marks it seen (every device): next time it's in Earlier, below the newer activity.
    await expect.poll(() => sqlValue(`select announcements_seen_at is not null from profiles where auth_user_id = '${player.auth}'`)).toBe("t");
    await page.reload();
    await expect(page.getByRole("heading", { name: "From CricSplit" })).toHaveCount(0);
    const earlier = page.locator("section", { has: page.getByRole("heading", { name: "Earlier" }) });
    await expect(earlier.getByTestId("announcement").filter({ hasText: title })).toHaveAttribute("data-seen", "1");
  });

  test("the bell shows the unread count; tapping an item opens it and marks it read; Mark all read clears it", async ({ as }) => {
    const { player, playerId } = await setUp();
    announcementsSeen(playerId);
    const page = await as(player);
    await page.goto("/dashboard");
    // Added to the team, match costs, payment approved.
    const bell = page.getByRole("link", { name: "Notifications, 3 new" });
    await expect(bell).toBeVisible();
    await expect(page.getByTestId("bell-count")).toHaveText("3");

    // The bell is on other screens too.
    await page.goto("/payments");
    await expect(page.getByRole("link", { name: /^Notifications, 3 new$/ })).toBeVisible();

    await page.getByRole("link", { name: /^Notifications/ }).click();
    await expect(page).toHaveURL(/\/notifications$/);
    const items = page.getByTestId("notification");
    await expect(items).toHaveCount(3);
    // Newest first.
    await expect(items.first()).toContainText("Payment approved");
    await expect(items.first()).toContainText("₹300 to Bell Team");
    await expect(items.nth(1)).toContainText("your share is ₹300");
    await expect(items.nth(2)).toContainText("Bell added you to the team.");

    // Tap: opens what it's about and counts as read.
    await items.first().click();
    await expect(page).toHaveURL(/\/payments$/);
    await expect(page.getByRole("link", { name: "Notifications, 2 new" })).toBeVisible();

    // Read ones move to Earlier and fade; new ones stay at the top.
    await page.goto("/notifications");
    await expect(page.getByRole("list", { name: "New notifications" }).getByTestId("notification")).toHaveCount(2);
    const earlier = page.getByRole("list", { name: "Earlier notifications" }).getByTestId("notification");
    await expect(earlier).toHaveCount(1);
    await expect(earlier.first()).toContainText("Payment approved");
    await expect(earlier.first()).toHaveAttribute("data-read", "1");

    await press(page, "Mark all read");
    await expect(page.getByRole("button", { name: "Mark all read" })).toHaveCount(0);
    await expect(page.getByRole("list", { name: "New notifications" })).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Earlier notifications" }).getByTestId("notification")).toHaveCount(3);
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
    await expect(page.getByTestId("bell-count")).toHaveCount(0);
  });

  test("the count stops at 9+, and someone else's item doesn't open", async ({ as }) => {
    const { player, playerId, cap } = await setUp();
    sql(`insert into notifications (player_id, kind, title, body, link)
         select '${playerId}', 'team_reopened', 'Test ' || g, '', '/teams' from generate_series(1, 9) g`);
    announcementsSeen(playerId);
    const page = await as(player);
    await page.goto("/teams");
    await expect(page.getByTestId("bell-count")).toHaveText("9+");
    await expect(page.getByRole("link", { name: "Notifications, 12 new" })).toBeVisible();

    // The captain tries to open one of hers: he's sent to his own list, and it stays unread.
    const hers = sqlValue(`select id from notifications where player_id = '${playerId}' limit 1`);
    const other = await as(cap);
    await other.goto(`/notifications/${hers}`);
    await expect(other).toHaveURL(/\/notifications$/);
    expect(sqlValue(`select read_at is null from notifications where id = '${hers}'`)).toBe("t");
  });

  test("Not received: the player gets a bell item and the WhatsApp message is queued", async ({ as }) => {
    const { cap, player, playerId, team } = await setUp();
    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 10000, p_method: "upi", p_app: "gpay", p_utr: utr() });
    const capPage = await as(cap);
    await capPage.goto(`/teams/${team}/payments`);
    await capPage.getByRole("button", { name: "Not received" }).click();
    await capPage.getByPlaceholder(/Reason/).fill("Not in my bank statement");
    await press(capPage, "Not received");
    // WhatsApp isn't set up in tests: logged as skipped, nothing sent.
    await expect.poll(() => sqlValue(`select status || '|' || coalesce(detail, '') from message_log
                                        where template = 'payment_not_received' and team_id = '${team}' order by id desc limit 1`))
      .toBe("skipped|WhatsApp isn't set up here");

    announcementsSeen(playerId);
    const page = await as(player);
    await page.goto("/notifications");
    const item = page.getByTestId("notification").first();
    await expect(item).toContainText("Payment not received");
    await expect(item).toContainText("Reason: Not in my bank statement. This amount is still due.");
    await item.click();
    await expect(page).toHaveURL(new RegExp(`/teams/${team}/pay$`));
  });

  test("an announcement the player hasn't seen adds 1 to the number (never a dot); opening Notifications clears it", async ({ as }) => {
    const { player, playerId } = await setUp();
    const title = "Bell news " + uid();
    sql(`insert into announcements (title, body, place) values ('${title}', 'Nets on Friday.', 'home')`);
    try {
      const page = await as(player);   // a fresh phone: hasn't seen it
      await page.goto("/dashboard");
      await expect(page.getByTestId("bell-count")).toHaveText("4");
      await expect(page.getByRole("link", { name: "Notifications, 4 new" })).toBeVisible();
      await page.getByRole("link", { name: /^Notifications/ }).click();
      await expect(page.getByText(title)).toBeVisible();
      await expect.poll(() => sqlValue(`select announcements_seen_at is not null from profiles where id = '${playerId}'`)).toBe("t");
      await page.goto("/dashboard");
      await expect(page.getByTestId("bell-count")).toHaveText("3");
      // A fresh login in another browser agrees with the list: no +1 for the announcement (13 Dec 2026).
      const other = await as(player);
      await other.goto("/dashboard");
      await expect(other.getByTestId("bell-count")).toHaveText("3");
    } finally {
      sql(`delete from announcements where title = '${title}'`);
    }
  });
});
