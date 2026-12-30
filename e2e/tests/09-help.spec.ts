import { expect, makeTeam, newPerson, PEOPLE, rpc, sql, sqlValue, test, uid, toStep2, openTab } from "./helpers";

const officeXI = () => sqlValue("select id from teams where name = 'Office XI'");

test.describe("Help", () => {
  test("the uptime check gets a plain yes without logging in, and nothing else", async ({ as }) => {
    const page = await as(null);
    const res = await page.request.get("/api/health", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  test("no other site can show CricSplit inside its own page, and the browser's safety headers are on", async ({ as }) => {
    const page = await as(null);
    const res = (await page.goto("/"))!;
    const h = res.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["strict-transport-security"]).toContain("max-age=");
  });

  test("a tip near the right edge stays on screen and never lets the page scroll sideways", async ({ as }) => {
    const page = await as("rahul");
    await page.goto(`/teams/${sqlValue("select id from teams where name = 'Office XI'")}`);
    await page.getByRole("button", { name: "What is Draft, Collecting, Settled and Archived?" }).click();
    const note = page.getByRole("note").filter({ hasText: /Collecting/ });
    await expect(note).toBeVisible();
    const box = (await note.boundingBox())!;
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    expect(box.x).toBeGreaterThanOrEqual(15);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test("a tip low on the screen opens above its ⓘ, all of it in sight", async ({ as }) => {
    const page = await as("rahul");
    await page.goto(`/teams/${sqlValue("select id from teams where name = 'Office XI'")}`);
    const button = page.getByRole("button", { name: "What is Draft, Collecting, Settled and Archived?" });
    await expect(button).toBeVisible();
    // A shorter screen, so that the ⓘ is near its bottom edge.
    const at = (await button.boundingBox())!;
    await page.setViewportSize({ width: page.viewportSize()!.width, height: Math.ceil(at.y + at.height + 30) });
    await button.evaluate((el: HTMLElement) => el.click());
    const note = page.getByRole("note").filter({ hasText: /Collecting/ });
    await expect(note).toBeVisible();
    const b = (await button.boundingBox())!, n = (await note.boundingBox())!;
    expect(n.y).toBeGreaterThanOrEqual(0);
    expect(n.y + n.height).toBeLessThanOrEqual(b.y);
  });

  test("holding down a link doesn't open the phone's link menu", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/profile");
    const link = page.getByRole("link", { name: "Help & FAQs" });
    expect(await link.evaluate((el) => getComputedStyle(el).getPropertyValue("-webkit-touch-callout") || "none")).toBe("none");
    const blocked = await link.evaluate((el) => {
      const e = new PointerEvent("contextmenu", { bubbles: true, cancelable: true, pointerType: "touch" });
      return !el.dispatchEvent(e);
    });
    expect(blocked).toBe(true);
  });

  test("ⓘ tips open in place and close with Escape", async ({ as }) => {
    const page = await as("rahul");
    await page.goto(`/teams/${officeXI()}/pay`);
    await toStep2(page);
    await page.getByRole("radiogroup", { name: "How did you pay?" }).getByRole("radio", { name: "PhonePe" }).click();
    await page.getByRole("button", { name: "Can't upload? Enter the UTR instead" }).click();
    const tip = page.getByRole("button", { name: "What is the UTR?" });
    await tip.click();
    await expect(tip).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("note").filter({ hasText: /12-digit number your UPI app shows/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("note").filter({ hasText: /12-digit number/ })).toBeHidden();
    await page.goto(`/teams/${officeXI()}`);
    await page.getByRole("button", { name: "What is Draft, Collecting, Settled and Archived?" }).click();
    await expect(page.getByRole("note").filter({ hasText: /Payments clear your oldest match first/ })).toBeVisible();
  });

  test("the guide has a section for players and for captains, with pictures, open to everyone", async ({ as }) => {
    const page = await as(null);
    await page.goto("/help");
    await expect(page.getByRole("heading", { name: "How It Works" })).toBeVisible();
    // Each topic opens its steps and its picture.
    let topics = 0;
    for (const [tab, heading] of [["Players", "For players"], ["Captains", "For captains & treasurers"]] as const) {
      await openTab(page, tab);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      const folds = page.getByRole("tabpanel").locator("details.fold");
      for (let i = 0; i < await folds.count(); i++, topics++) {
        await folds.nth(i).locator("summary").click();
        await expect(folds.nth(i).getByRole("listitem").first()).toBeVisible();
        const img = folds.nth(i).locator("img:visible");
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      }
    }
    expect(topics).toBe(9);
    await openTab(page, "FAQs");
    await expect(page.getByRole("heading", { name: "Questions and answers" })).toBeVisible();
  });

  test("the pictures follow Day or Night: the player's choice, else the phone's; only the one shown is downloaded", async ({ as }) => {
    for (const [phone, choice, src] of [
      ["light", null, "/guide/player-owe.webp"], ["dark", null, "/guide/player-owe-night.webp"],
      ["dark", "light", "/guide/player-owe.webp"], ["light", "dark", "/guide/player-owe-night.webp"],
    ] as const) {
      // A fresh browser each time: a picture it already has would be asked for again from its memory.
      const page = await as(null);
      const asked: string[] = [];
      page.on("request", (r) => { if (r.url().includes("/guide/")) asked.push(new URL(r.url()).pathname); });
      const shown = page.locator("#player-owe img:visible");
      await page.emulateMedia({ colorScheme: phone });
      await page.goto("/privacy");
      await page.evaluate((c) => { if (c) localStorage.setItem("cs-theme", c); else localStorage.removeItem("cs-theme"); }, choice);
      await page.goto("/help#player-owe");
      await expect(shown).toHaveCount(1);
      await expect(shown).toHaveAttribute("src", src);
      await shown.scrollIntoViewIfNeeded();
      await expect.poll(() => shown.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      expect(asked).toEqual([src]);
    }
  });

  test("a link to one question opens its tab and the answer, and so does a link to a topic", async ({ as }) => {
    const page = await as(null);
    for (const [id, tab] of [["paid-back", "FAQs"], ["captain-approve", "Captains"]] as const) {
      await page.goto("/privacy");
      await page.goto(`/help#${id}`);
      await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(`#${id}`)).toHaveAttribute("open", "");
      await expect(page.locator(`#${id} summary`)).toBeInViewport();
    }
  });

  test("a new player gets three quick slides once", async ({ as }) => {
    const me = newPerson("Fresh " + uid());
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/dashboard");
    await page.evaluate(() => { sessionStorage.setItem("cs-tour-test", "1"); localStorage.removeItem("cs-tour-done"); });
    await page.reload();
    const dialog = page.getByRole("dialog", { name: "This is what you owe" });
    await expect(dialog).toBeVisible();
    // It stands above the bottom bar: where the bar is, the tour is what a finger would touch.
    const bar = (await page.locator("[data-tabbar]").boundingBox())!;
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-tabbar]"), [bar.x + 40, bar.y + 20])).toBe(false);
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("dialog", { name: "Tap Pay, save the QR code" })).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: /my teams/i }).first()).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("a new captain's checklist ticks itself off and disappears", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Fresh XI " + uid());
    const cap = await as("kabir");
    await cap.goto(`/teams/${team}`);
    const list = cap.getByRole("region", { name: "Get your team going" });
    await expect(list).toContainText("0 of 4");
    const p = await rpc<string>("kabir", "add_player", { p_team: team, p_full_name: "Neha Kapoor", p_phone: PEOPLE.neha.phone.replace(/^91/, "") });
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.kabir.auth}'`);
    const m = await rpc<string>("kabir", "create_match", { p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Firsts", p_venue: "Test Ground", p_players: [me, p] });
    await cap.reload();
    await expect(list).toContainText("2 of 4");
    await expect(list.getByRole("link", { name: /Add the costs/ })).toHaveAttribute("href", `/matches/${m}`);
    await rpc("kabir", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 40000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("kabir", "finalize_match", { p_match: m });
    await cap.reload();
    await expect(cap.getByRole("region", { name: "Get your team going" })).toHaveCount(0);
  });

  test("the checklist hides while matches are locked, and the captain can hide it", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Locked XI " + uid());
    const cap = await as("kabir");
    try {
      sql("update app_settings set on_value = false where key = 'matches_open'");
      await cap.goto(`/teams/${team}`);
      await expect(cap.getByRole("heading", { name: /Matches/ })).toBeVisible();
      await expect(cap.getByRole("region", { name: "Get your team going" })).toHaveCount(0);
    } finally {
      sql("update app_settings set on_value = true where key = 'matches_open'");
    }
    await cap.reload();
    const list = cap.getByRole("region", { name: "Get your team going" });
    await expect(list).toBeVisible();
    await list.getByRole("button", { name: "Hide" }).click();
    await expect(list).toHaveCount(0);
    await cap.reload();
    await expect(cap.getByRole("heading", { name: /Matches/ })).toBeVisible();
    await expect(cap.getByRole("region", { name: "Get your team going" })).toHaveCount(0);
  });
});
