import { expect, makeTeam, newPerson, openFold, openTab, openHistory, PEOPLE, rpc, sql, sqlValue, test, uid } from "./helpers";

/**
 * Owner, 13 Dec 2026:
 * - Record a payment: with "Players can pay in advance" off, only players who owe are listed, and with
 *   nobody owing there's a note instead of the form. History names open the player card.
 * - The bottom bar lines up with the page's cards.
 * - Light mode and "Hide amounts" stay on even if React redraws the page and wipes them.
 */
test.describe("Payments page, bottom bar, saved choices", () => {
  test("Record a payment lists only players who owe; nobody owing shows a note; History names open the card", async ({ as }) => {
    const sam = newPerson(`Sam Owes ${uid()}`);
    const { team, ids } = await makeTeam("amandeep", "Record XI " + uid(), [
      { name: "Rahul Sharma", phone: PEOPLE.rahul.phone }, { name: sam.name, phone: sam.phone },
    ]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const cap = await as("amandeep");
    // The test stack runs with every switch on; this check is about "Players can pay in advance" off.
    sql("update app_settings set on_value = false where key = 'advance_open'");
    try {

      // Nothing finalized yet: nobody owes, so no form.
      await cap.goto(`/teams/${team}/payments`);
      await openTab(cap, "Record");
      await expect(cap.getByTestId("record-none")).toContainText("Nobody owes the team anything right now.");
      await expect(cap.getByRole("combobox", { name: /Who paid/ })).toHaveCount(0);

      // A match: the captain paid ₹900, so Rahul and Sam owe ₹300 each.
      const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: day, p_opponent: "Rec XI", p_venue: "Test Ground",
        p_players: [me, ids["Rahul Sharma"], ids[sam.name]] });
      await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 90000, p_category: "ground", p_description: null,
        p_paid_by: me, p_split_type: "all", p_sharers: [] });
      await rpc("amandeep", "finalize_match", { p_match: m });
      await rpc("amandeep", "record_payment", { p_team: team, p_player: ids["Rahul Sharma"], p_amount_paise: 30000, p_direction: "in",
        p_method: "cash", p_paid_at: new Date().toISOString() });

      await cap.goto(`/teams/${team}/payments`);
      await openTab(cap, "Record");
      await expect(cap.getByTestId("record-none")).toHaveCount(0);
      const options = await cap.locator("select option:not([disabled])").allTextContents();
      expect(options.some((o) => o.includes(sam.name) && o.includes("owes ₹300"))).toBe(true);
      expect(options.some((o) => o.includes("Rahul Sharma"))).toBe(false);   // paid up: not listed

      // History: Rahul's name opens his card.
      await openHistory(cap);
      await cap.getByRole("button", { name: "Rahul Sharma" }).first().click();
      await expect(cap.getByTestId("player-card")).toContainText("Rahul Sharma");

      // Switched on, everyone in the squad can be recorded again.
      sql("update app_settings set on_value = true where key = 'advance_open'");
      await cap.goto(`/teams/${team}/payments`);
      await openTab(cap, "Record");
      const all = await cap.locator("select option:not([disabled])").allTextContents();
      expect(all.some((o) => o.includes("Rahul Sharma"))).toBe(true);
    } finally {
      sql("update app_settings set on_value = true where key = 'advance_open'");
    }
  });

  test("the bottom bar's edges line up with the page's cards, on a phone and on a wider screen", async ({ as }) => {
    const page = await as("amandeep");
    for (const width of [390, 700]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto("/dashboard");
      const bar = await page.locator("[data-tabbar] > div").boundingBox();
      const main = await page.locator("main").first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return { left: r.left + parseFloat(s.paddingLeft), right: r.right - parseFloat(s.paddingRight) };
      });
      expect(bar, `width ${width}`).not.toBeNull();
      expect(Math.abs(bar!.x - main.left), `left edge at ${width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(bar!.x + bar!.width - main.right), `right edge at ${width}px`).toBeLessThanOrEqual(1);
    }
  });

  test("the bright lens sits behind the selected tab and moves when another tab is tapped", async ({ as }) => {
    const page = await as("amandeep");
    const centre = async (sel: string) => { const b = (await page.locator(sel).boundingBox())!; return b.x + b.width / 2; };
    await page.goto("/dashboard");
    await expect.poll(async () => Math.abs(await centre("[data-testid=tab-lens]") - await centre('[data-tab="/dashboard"]'))).toBeLessThan(2);
    await page.locator('[data-tab="/teams"]').click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect.poll(async () => Math.abs(await centre("[data-testid=tab-lens]") - await centre('[data-tab="/teams"]'))).toBeLessThan(2);
    // Not one of the four tabs (a match, the bell list...): no lens.
    await page.goto("/notifications");
    await expect(page.getByTestId("tab-lens")).toHaveCSS("opacity", "0");
  });

  test("the bar slims while reading down and comes back on scrolling up, at the top, and on a tap", async ({ as }) => {
    const page = await as("amandeep");
    await page.goto("/help#faqs"); // a long list: Help's other tabs are short since Under Lights
    const nav = page.locator("[data-tabbar]");
    const body = page.locator(".tabbar-body");
    await expect(nav).not.toHaveAttribute("data-compact", /.*/);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); }
    await expect(nav).toHaveAttribute("data-compact", "");
    await expect.poll(async () => (await body.boundingBox())!.height).toBeLessThan(56);
    await expect(page.locator(".tab-label").first()).toHaveCSS("opacity", "0");
    // A small wobble doesn't bring it back; a real scroll up does.
    await page.mouse.wheel(0, -4);
    await page.waitForTimeout(150);
    await expect(nav).toHaveAttribute("data-compact", "");
    await page.mouse.wheel(0, -60);
    await expect(nav).not.toHaveAttribute("data-compact", /.*/);
    await expect.poll(async () => (await body.boundingBox())!.height).toBeGreaterThan(62); // 64 px since Under Lights (was 68)
    // Small again, then a tap on the bar brings it back.
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); }
    await expect(nav).toHaveAttribute("data-compact", "");
    await body.dispatchEvent("pointerdown");
    await expect(nav).not.toHaveAttribute("data-compact", /.*/);
    // Back at the top: full.
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(nav).not.toHaveAttribute("data-compact", /.*/);
  });

  test("Light mode and Hide amounts come back if a redraw wipes them (dark phone)", async ({ as }) => {
    const page = await as("amandeep");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => { localStorage.setItem("cs-theme", "light"); localStorage.setItem("cs-hide-amounts", "1"); });
    await page.goto("/dashboard");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(html).toHaveAttribute("data-hide", "1");
    // What React's full redraw does to <html>.
    await page.evaluate(() => { delete document.documentElement.dataset.theme; delete document.documentElement.dataset.hide; });
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(html).toHaveAttribute("data-hide", "1");
    // The status bar colour follows the choice, not the dark phone.
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content)))
      .toEqual(expect.arrayContaining(["#aecbe4"]));
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].every((m) => m.content === "#aecbe4"))).toBe(true);

    // Choosing Auto on Profile really goes back to following the phone (the watcher doesn't fight it).
    await page.goto("/profile");
    await openFold(page, "Appearance");
    await page.getByRole("radio", { name: "Auto" }).click();
    await expect(html).not.toHaveAttribute("data-theme", /.+/);
    expect(await page.evaluate(() => localStorage.getItem("cs-theme"))).toBeNull();
  });
});
