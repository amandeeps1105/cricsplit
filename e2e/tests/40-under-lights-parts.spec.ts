import { expect, makeTeam, newPerson, sql, test, uid } from "./helpers";

/** Under Lights, group 1 (owner, 23 Dec 2026): the shared parts of the new look. */
test.describe("Under Lights: shared parts", () => {
  test("glass tabs: tap, arrow keys and dragging the lens all pick a tab", async ({ as }) => {
    const cap = newPerson("Glass Cap " + uid());
    const { team } = await makeTeam(cap, "Glass XI " + uid());
    const page = await as(cap);
    await page.goto(`/teams/${team}`);
    const tabs = page.getByRole("tablist").first().getByRole("tab");
    const last = (await tabs.count()) - 1;
    expect(last).toBeGreaterThan(0);
    await tabs.nth(last).click();
    await expect(tabs.nth(last)).toHaveAttribute("aria-selected", "true");
    await tabs.nth(last).press("ArrowRight");
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    // Clear of the bottom bar: a new team's checklist can push the tabs down behind it.
    await tabs.nth(0).evaluate((el) => el.scrollIntoView({ block: "center" }));
    const from = (await tabs.nth(0).boundingBox())!, to = (await tabs.nth(last).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await expect(tabs.nth(0), "nothing changes until the finger lifts").toHaveAttribute("aria-selected", "true");
    await page.mouse.up();
    await expect(tabs.nth(last)).toHaveAttribute("aria-selected", "true");
    // The next plain tap still works after a drag.
    await tabs.nth(0).click();
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  });

  test("bottom bar: dragging the lens opens the tab; + is its own round button on the right", async ({ as }) => {
    const page = await as("amandeep");
    await page.goto("/dashboard");
    const plus = page.locator("[data-tabbar]").getByRole("button", { name: "New match" });
    await expect(plus).toBeVisible();
    const bar = (await page.locator(".tabbar-body").boundingBox())!, p = (await plus.boundingBox())!;
    expect(p.x).toBeGreaterThan(bar.x + bar.width);
    expect(Math.abs(p.width - p.height)).toBeLessThan(1);
    const centre = async (href: string) => { const b = (await page.locator(`[data-tab="${href}"]`).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
    await page.mouse.move(...(await centre("/dashboard")));
    await page.mouse.down();
    await page.mouse.move(...(await centre("/payments")), { steps: 8 });
    await page.mouse.up();
    await expect(page).toHaveURL(/\/payments$/);
  });

  test("open/close sections: one open at a time, and its heading slides to the top", async ({ as }) => {
    const page = await as("amandeep");
    await page.goto("/help");
    const folds = page.locator("details.fold");
    await folds.nth(3).locator("summary").click();
    await expect(folds.nth(3)).toHaveAttribute("open", "");
    await folds.nth(1).locator("summary").click();
    await expect(folds.nth(1)).toHaveAttribute("open", "");
    await expect(folds.nth(3)).not.toHaveAttribute("open", /.*/);
    await expect.poll(async () => Math.round((await folds.nth(1).locator("summary").boundingBox())!.y)).toBeLessThan(90);
    expect((await folds.nth(1).locator("summary").boundingBox())!.y, "clear of the bar at the top").toBeGreaterThanOrEqual(55);
  });

  test("Reduce transparency: the bar and tabs are solid", async ({ as }) => {
    const page = await as("amandeep");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
    await page.goto("/dashboard");
    const look = await page.locator(".tabbar-body").evaluate((el) => { const s = getComputedStyle(el); return { filter: s.backdropFilter, bg: s.backgroundColor }; });
    expect(look.filter).toBe("none");
    expect(look.bg).toMatch(/^rgb\(/); // no see-through part
  });

  test("no sideways scrolling at 360, 390 and 768 px, light and dark", async ({ as }) => {
    test.setTimeout(180_000);
    const page = await as("amandeep");
    const team = sql("select id from teams where name = 'Office XI' order by created_at limit 1");
    const match = sql(`select id from matches where team_id = '${team}' order by created_at, id limit 1`);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [360, 390, 768]) {
        await page.setViewportSize({ width, height: 844 });
        for (const path of ["/dashboard", "/teams", `/teams/${team}`, `/teams/${team}/players`, `/matches/${match}`, "/payments", "/profile", "/help"]) {
          await page.goto(path);
          const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(over, `${path} at ${width} (${colorScheme})`).toBeLessThanOrEqual(0);
        }
      }
    }
  });
});
