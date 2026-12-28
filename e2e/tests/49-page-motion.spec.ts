import type { Page } from "@playwright/test";
import { expect, makeTeam, newPerson, sql, test, uid } from "./helpers";

/** Movement between screens (owner, 28 Dec 2026): src/components/PageMotion.tsx. */
function ready(name: string) {
  const who = newPerson(name);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${who.auth}'`);
  return who;
}

/** Notes every movement: "in" and "back" on the page, "fade" for the tabs. */
async function watch(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    const root = document.querySelector<HTMLElement>(".app-root")!;
    const look = () => {
      const m = root.dataset.move ?? ("tabFade" in document.documentElement.dataset ? "fade" : "");
      if (m && seen.at(-1) !== m) seen.push(m);
    };
    new MutationObserver(look).observe(root, { attributes: true, attributeFilter: ["data-move"] });
    new MutationObserver(look).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tab-fade"] });
  });
}
const seen = (page: Page) => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.splice(0));
const still = (page: Page) => expect(page.locator("html:not([data-tab-fade]) .app-root:not([data-move])")).toHaveCount(1);
const tab = (page: Page, href: string) => page.locator(`[data-tabbar] a[href="${href}"]`);

test.describe("Movement between screens", () => {
  test("tabs fade, opening slides in, our back arrow slides back; the phone's own Back adds nothing", async ({ as }) => {
    const cap = ready("Motion Cap " + uid());
    const name = "Motion XI " + uid();
    const { team } = await makeTeam(cap, name, []);
    const page = await as(cap);
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await watch(page);

    await tab(page, "/teams").click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
    await still(page);
    expect((await seen(page))[0]).toBe("fade");

    await page.locator(`main a[href="/teams/${team}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`/teams/${team}$`));
    await still(page);
    expect(await seen(page)).toEqual(["in"]);

    await page.getByRole("link", { name: "Back" }).or(page.getByRole("button", { name: "Back", exact: true })).first().click();
    await expect(page).toHaveURL(/\/teams$/);
    await still(page);
    expect(await seen(page)).toEqual(["back"]);

    // The phone's own Back and Forward.
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`/teams/${team}$`));
    await page.goBack();
    await expect(page).toHaveURL(/\/teams$/);
    await page.waitForTimeout(300);
    expect(await seen(page)).toEqual([]);
  });

  test("an opened page starts at the top; going back keeps your place", async ({ as }) => {
    const cap = ready("Motion Scroll " + uid());
    for (const n of [1, 2, 3, 4, 5, 6]) await makeTeam(cap, `Scroll ${n} ` + uid(), []);
    const page = await as(cap);
    await page.goto("/teams", { waitUntil: "networkidle" });
    const last = page.locator('main a[href^="/teams/"]:not([href="/teams/new"])').last();
    await last.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const y = await page.evaluate(() => Math.round(window.scrollY));
    expect(y).toBeGreaterThan(50);
    await last.click();
    await expect(page).toHaveURL(/\/teams\/[0-9a-f-]+$/);
    await still(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.getByRole("link", { name: "Back" }).or(page.getByRole("button", { name: "Back", exact: true })).first().click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(y);
  });

  test("a slow tab never holds the screen still", async ({ as }) => {
    const page = await as(ready("Motion Slow " + uid()));
    // Nothing is prepared in the background here, and the new tab is held back.
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route(/\/payments\?.*_rsc/, async (route) => { await held; await route.continue().catch(() => {}); });
    await page.goto("/dashboard", { waitUntil: "load" });
    await expect(tab(page, "/payments")).toBeVisible();
    await tab(page, "/payments").click();
    await expect(page.locator("html[data-tab-fade]")).toHaveCount(0);
    await expect(page.getByRole("progressbar", { name: "Loading" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/dashboard");
    release();
    await expect(page).toHaveURL(/\/payments$/);
    await still(page);
  });

  test("Reduce motion: no movement", async ({ as }) => {
    const page = await as(ready("Motion Calm " + uid()));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await watch(page);
    await tab(page, "/teams").click();
    await expect(page).toHaveURL(/\/teams$/);
    await page.getByRole("link", { name: "Start a New Team" }).click();
    await expect(page).toHaveURL(/\/teams\/new$/);
    await page.waitForTimeout(200);
    expect(await seen(page)).toEqual([]);
  });
});
