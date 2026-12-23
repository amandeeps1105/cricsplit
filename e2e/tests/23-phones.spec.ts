import type { Page } from "@playwright/test";
import { expect, makeTeam, newPerson, press, rpc, sql, sqlValue, test, uid, openFold } from "./helpers";

/**
 * Security round, group 4 (website): the screens hold up on the phones people really have —
 * large text, a folded phone's narrow cover screen, an unfolded one — and nothing breaks when the
 * signal drops in the middle of using CricSplit.
 */

/** Pages a captain and player use most, for one fresh team with a match and a payment. */
async function setUp() {
  const cap = newPerson(`Phone Captain ${uid()}`);
  const player = newPerson(`Phone Player ${uid()}`);
  sql(`update profiles set history_consent_at = now(), upi_id = null where auth_user_id in ('${cap.auth}', '${player.auth}')`);
  const { team, ids } = await makeTeam(cap, "Phones XI " + uid(), [{ name: player.name, phone: player.phone }]);
  const capId = sqlValue(`select id from profiles where auth_user_id = '${cap.auth}'`);
  const match = await rpc<string>(cap, "create_match", {
    p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Long Named Opposition Cricket Club", p_venue: "Ground",
    p_players: [capId, ids[player.name]],
  });
  const playing = await rpc<string>(cap, "ask_availability", { p_team: team, p_opponent: "Long Named Opposition Cricket Club", p_venue: "Ground",
    p_match_date: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10), p_start_time: "07:30", p_needed: 11,
    p_reply_by: new Date(Date.now() + 86400_000).toISOString() });
  return { cap, player, team, match, playing };
}

const PAGES = (team: string, match: string, playing: string) => [
  "/dashboard", "/teams", `/teams/${team}`, `/teams/${team}/players`, `/teams/${team}/payments`, `/teams/${team}/pay`,
  `/matches/${match}`, "/payments", "/notifications", "/profile", "/profile/logins", "/profile/reports", `/report?match=${match}`,
  "/help", "/privacy", `/teams/${team}/playing/new`, `/playing/${playing}`, `/playing/${playing}/edit`,
];

/** Anything wider than the screen (the page scrolls sideways, or something is cut off at the edge). */
async function sideways(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > w + 1) out.push(`page is ${document.documentElement.scrollWidth}px wide on a ${w}px screen`);
    for (const el of Array.from(document.querySelectorAll("main *"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Things inside a sideways-scrolling strip are meant to go past the edge.
      let p: Element | null = el.parentElement, scrolls = false;
      while (p) { const s = getComputedStyle(p); if (s.overflowX === "auto" || s.overflowX === "scroll" || s.overflowX === "hidden") { scrolls = true; break; } p = p.parentElement; }
      if (!scrolls && r.right > w + 1) out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 40)}" ends at ${Math.round(r.right)}px`);
    }
    return out.slice(0, 5);
  });
}

async function walk(page: Page, paths: string[]) {
  const problems: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator("main").first()).toBeVisible();
    for (const p of await sideways(page)) problems.push(`${path}: ${p}`);
  }
  return problems;
}

test.describe("Security round, group 4: real phones", () => {
  test("large text (200%): nothing runs off the side of the screen", async ({ as }) => {
    const { cap, team, match, playing } = await setUp();
    const page = await as(cap);
    // Phones with "Large text" make every rem bigger; 200% is the most Android and iPhone offer for web pages.
    await page.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }); });
    expect(await walk(page, PAGES(team, match, playing))).toEqual([]);
  });

  test("a folded phone's narrow cover screen (280px) and an unfolded one (720px)", async ({ as }) => {
    const { cap, team, match, playing } = await setUp();
    const page = await as(cap);
    await page.setViewportSize({ width: 280, height: 650 });
    const folded = await walk(page, PAGES(team, match, playing));
    await page.setViewportSize({ width: 720, height: 680 });
    const unfolded = await walk(page, PAGES(team, match, playing));
    expect({ folded, unfolded }).toEqual({ folded: [], unfolded: [] });
  });

  test("the signal drops: taps and saves say so instead of breaking, and work again once it's back", async ({ as }) => {
    const { player, team } = await setUp();
    const page = await as(player);
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    await openFold(page, "Your Details");
    await page.context().setOffline(true);
    // Saving a form with no signal: a clear message, the page stays.
    await page.getByLabel("Name").first().fill(player.name + " B");
    await page.getByRole("button", { name: /^Save/ }).first().click();
    await expect(page.getByText("You're offline, so this wasn't saved. Check your internet and try again.")).toBeVisible();
    await expect(page).toHaveURL(/\/profile$/);
    // (Opening a page with no signal shows the "You're offline" page: 12-install.spec.ts.)
    // Signal back: it works again, and the save goes through.
    await page.context().setOffline(false);
    await page.goto("/profile");
    await openFold(page, "Your Details");
    await page.getByLabel("Name").first().fill(player.name + " B");
    await press(page, /^Save/);
    expect(sqlValue(`select full_name from profiles where auth_user_id = '${player.auth}'`)).toBe(player.name + " B");
    await page.goto(`/teams/${team}`);
    await expect(page.locator("main").first()).toBeVisible();
  });
});
