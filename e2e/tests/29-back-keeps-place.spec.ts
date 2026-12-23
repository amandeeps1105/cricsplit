import type { Page } from "@playwright/test";
import { expect, makeTeam, PEOPLE, rpc, sqlValue, test, uid } from "./helpers";

/**
 * Back keeps your place (owner, 11 Dec 2026): Profile → Help & FAQs → Back used to open Profile
 * fresh at the top. The back arrow now goes back in history when the screen it points to is the
 * one just behind, so the browser puts you back where you were. The phone's/browser's Back too.
 */
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

async function scrollTo(page: Page, name: string) {
  const link = page.getByRole("link", { name });
  await link.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 40));
  const y = await scrollY(page);
  expect(y).toBeGreaterThan(150);
  return y;
}

test.describe("Back keeps your place", () => {
  test("Profile → Help & FAQs or Your logins → back arrow: Profile stays at Help & account", async ({ as }) => {
    const page = await as("rahul");
    // A short screen: with its sections closed (Under Lights), Profile hardly scrolls on a tall one.
    await page.setViewportSize({ width: 412, height: 560 });
    await page.goto("/profile");
    for (const [link, back] of [["Help & FAQs", "Back"], ["Your logins", "Back"]] as const) {
      const y = await scrollTo(page, link);
      await page.getByRole("link", { name: link }).click();
      await page.waitForURL((u) => u.pathname !== "/profile");
      await page.getByRole("link", { name: back, exact: true }).first().click();
      await page.waitForURL("**/profile");
      await expect.poll(() => scrollY(page)).toBeGreaterThan(y - 60);
    }
    // The phone's / browser's own Back as well.
    const y = await scrollTo(page, "Help & FAQs");
    await page.getByRole("link", { name: "Help & FAQs" }).click();
    await page.waitForURL("**/help");
    await page.goBack();
    await page.waitForURL("**/profile");
    await expect.poll(() => scrollY(page)).toBeGreaterThan(y - 60);
  });

  test("opened straight from a link, the back arrow still goes to its screen", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/help");
    await page.getByRole("link", { name: "Back", exact: true }).first().click();
    await page.waitForURL("**/profile");
    expect(await scrollY(page)).toBe(0);
  });

  test("team page → match → back arrow: the team page keeps its place", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "Back Test " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const today = new Date();
    // Enough matches that the team page scrolls.
    let last = "";
    for (let i = 0; i < 8; i++) {
      const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
      last = await rpc<string>("amandeep", "create_match", {
        p_team: team, p_match_date: d, p_opponent: `Scroll XI ${i + 1}`, p_venue: "Test Ground", p_players: [me, ids["Rahul Sharma"]],
      });
    }
    const page = await as("amandeep");
    await page.goto(`/teams/${team}`);
    const card = page.getByRole("link", { name: /Scroll XI 8/ }).first();
    await card.scrollIntoViewIfNeeded();
    const y = await scrollY(page);
    expect(y).toBeGreaterThan(150);
    await card.click();
    await page.waitForURL(`**/matches/${last}`);
    await page.getByRole("link", { name: "Back", exact: true }).first().click();
    await page.waitForURL(`**/teams/${team}`);
    await expect.poll(() => scrollY(page)).toBeGreaterThan(y - 60);
  });
});
