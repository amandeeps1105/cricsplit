import type { Page } from "@playwright/test";
import { expect, makeTeam, openTab, PEOPLE, rpc, sql, sqlValue, test, toStep2, uid } from "./helpers";

// People double-tap on phones, especially on a slow connection. A double tap must never
// record something twice.

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);

async function teamWithDue() {
  const { team, ids } = await makeTeam("amandeep", "Double Tap " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
  const me = pid(PEOPLE.amandeep.auth);
  const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Tap FC", p_venue: "Test Ground", p_players: [me, ids["Rahul Sharma"]] });
  await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
  await rpc("amandeep", "finalize_match", { p_match: m });
  return { team, match: m };
}

test.describe("Double taps", () => {
  test("two identical saves sent at the same moment (two tabs, a retry): the database keeps one", async () => {
    const { team } = await teamWithDue();
    const rahul = pid(PEOPLE.rahul.auth);
    const send = () => rpc("amandeep", "record_payment", { p_team: team, p_player: rahul, p_amount_paise: 30000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString() });
    const results = await Promise.allSettled([send(), send()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(String((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason)).toMatch(/already saved/);
    expect(sqlValue(`select count(*) from payments where team_id = '${team}' and method = 'cash'`)).toBe("1");
  });

  // 28 Dec 2026: the connection drops after the save, before the phone hears back. The next try, however late, isn't a second save.
  const SAFE = "The connection dropped before we could confirm this. Try again: it won't be saved twice.";
  /** The next save reaches the server, but its answer never comes back. */
  async function loseTheAnswer(page: Page) {
    let lost = false;
    await page.route("**/*", async (route) => {
      if (lost || route.request().method() !== "POST" || !route.request().headers()["next-action"]) return route.fallback();
      lost = true;
      await route.fetch({ maxRedirects: 0 }).catch(() => {});
      await route.abort("internetdisconnected");
    });
  }

  test("a cost whose answer got lost: trying again a minute later adds nothing", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Lost Answer " + uid());
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Tap FC", p_venue: "Test Ground", p_players: [pid(PEOPLE.amandeep.auth)] });
    const count = () => sqlValue(`select count(*) from expenses where match_id = '${m}'`);
    const page = await as("amandeep");
    await page.goto(`/matches/${m}/expenses/new`);
    await page.getByRole("button", { name: "Ground Fee", exact: true }).click();
    await page.getByLabel("Amount").fill("500");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await loseTheAnswer(page);
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    await expect(page.getByText(SAFE)).toBeVisible();
    expect(count()).toBe("1");
    sql(`update expenses set created_at = created_at - interval '1 minute' where match_id = '${m}'`);
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    await expect(page).toHaveURL(new RegExp(`/matches/${m}$`));
    expect(count()).toBe("1");
  });

  test("a recorded payment whose answer got lost: one payment, one WhatsApp; the next one is new again", async ({ as }) => {
    const { team } = await teamWithDue();
    const count = () => sqlValue(`select count(*) from payments where team_id = '${team}' and method = 'cash'`);
    const told = () => sqlValue(`select count(*) from message_log where team_id = '${team}' and template = 'payment_recorded'`);
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/payments`);
    await openTab(page, "Record");
    const value = await page.locator('select[aria-label="Player"] option', { hasText: "Rahul Sharma" }).getAttribute("value");
    const fill = async () => {
      await page.getByLabel("Player", { exact: true }).selectOption(value!);
      await page.getByLabel("Amount", { exact: true }).last().fill("100");
    };
    const record = async () => {
      await page.getByRole("button", { name: "Record payment" }).click();
      await page.getByRole("button", { name: "Yes, record it" }).click();
    };
    const later = () => sql(`update payments set created_at = created_at - interval '1 minute' where team_id = '${team}'`);
    await loseTheAnswer(page);
    await fill();
    await record();
    await expect(page.getByText(SAFE)).toBeVisible();
    expect(count()).toBe("1");
    later();
    await record(); // what was typed is still there
    await expect(page.getByText("Payment recorded.")).toBeVisible();
    expect(count()).toBe("1");
    await expect.poll(told).toBe("1");
    // A real second ₹100 is a new payment.
    later();
    await fill();
    await record();
    await expect.poll(count).toBe("2");
    await expect.poll(told).toBe("2");
  });

  test("Create match", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Double Tap " + uid());
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/matches/new`);
    await page.getByLabel("Opponent").fill("Twice FC");
    await page.getByLabel("Ground").fill("Sector 21 ground");
    await page.getByRole("button", { name: "Create match" }).dblclick();
    await expect(page).toHaveURL(/\/matches\/[0-9a-f-]+$/);
    await page.waitForLoadState("networkidle");
    expect(sqlValue(`select count(*) from matches where team_id = '${team}'`)).toBe("1");
  });

  test("Add cost", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Double Tap " + uid());
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Tap FC", p_venue: "Test Ground", p_players: [pid(PEOPLE.amandeep.auth)] });
    const page = await as("amandeep");
    await page.goto(`/matches/${m}/expenses/new`);
    await page.getByRole("button", { name: "Ground Fee", exact: true }).click();
    await page.getByLabel("Amount").fill("500");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: /^Add ₹/ }).dblclick();
    await expect(page).toHaveURL(new RegExp(`/matches/${m}$`));
    await page.waitForLoadState("networkidle");
    expect(sqlValue(`select count(*) from expenses where match_id = '${m}'`)).toBe("1");
  });

  test("Submit payment for review", async ({ as }) => {
    const { team } = await teamWithDue();
    const page = await as("rahul");
    await page.goto(`/teams/${team}/pay`);
    await toStep2(page);
    await page.getByRole("radio", { name: "Cash" }).click();
    await page.getByRole("button", { name: /for review/ }).dblclick();
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("1");
  });

  test("Record cash", async ({ as }) => {
    const { team } = await teamWithDue();
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/payments`);
    await openTab(page, "Record");
    const value = await page.locator('select[aria-label="Player"] option', { hasText: "Rahul Sharma" }).getAttribute("value");
    await page.getByLabel("Player", { exact: true }).selectOption(value!);
    await page.getByLabel("Amount", { exact: true }).last().fill("300");
    await page.getByRole("button", { name: "Record payment" }).click();
    await page.getByRole("button", { name: "Yes, record it" }).dblclick();
    await expect(page.getByText("Payment recorded.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("1");
  });

  test("Approve", async ({ as }) => {
    const { team } = await teamWithDue();
    await rpc("rahul", "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/payments`);
    await page.getByRole("button", { name: "Approve" }).dblclick();
    await expect.poll(() => sqlValue(`select status from payments where team_id = '${team}'`)).toBe("confirmed");
    await page.waitForLoadState("networkidle");
    // No error shown for the second tap, and still exactly one payment.
    await expect(page.locator("[role=alert]:not(#__next-route-announcer__)").filter({ hasText: /\S/ })).toHaveCount(0);
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("1");
  });

  test("Finalize", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Double Tap " + uid());
    const me = pid(PEOPLE.amandeep.auth);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Tap FC", p_venue: "Test Ground", p_players: [me] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 50000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    const page = await as("amandeep");
    await page.goto(`/matches/${m}`);
    await page.getByRole("button", { name: "Slide to Share Dues" }).click();
    await page.getByRole("button", { name: "Finalize", exact: true }).dblclick();
    await expect(page.getByText("Finalized", { exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[role=alert]:not(#__next-route-announcer__)").filter({ hasText: /\S/ })).toHaveCount(0);
  });
});
