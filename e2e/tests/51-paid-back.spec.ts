import type { Page } from "@playwright/test";
import { expect, LAPTOP, makeTeam, newPerson, openTab, rpc, sql, sqlValue, test, uid } from "./helpers";

/** A player who paid upfront: "To get ₹30", then "Paid back"; the details are open at first, a tap closes or opens them, and nothing moves sideways (owner, 29 Dec 2026). */
const idOf = (who: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${who.auth}'`);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
function ready(name: string) {
  const who = newPerson(name);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${who.auth}'`);
  return who;
}
const today = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" }).format(new Date())
  + ", " + new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date());

/** The payer paid the whole ground fee: `total` rupees among three. */
async function setUp(payerName: string, total: number) {
  const cap = ready("Back Cap " + uid()), payer = ready(payerName), mate = ready("Back Mate " + uid());
  const { team } = await makeTeam(cap, "Back XI " + uid(), [payer, mate]);
  const match = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-2), p_opponent: "Lions", p_venue: "Test Ground", p_players: [idOf(cap), idOf(payer), idOf(mate)] });
  await rpc(cap, "save_expense", { p_expense: null, p_match: match, p_amount_paise: total * 100, p_category: "ground", p_description: null, p_paid_by: idOf(payer), p_split_type: "all", p_sharers: [] });
  await rpc(cap, "finalize_match", { p_match: match });
  const back = (rupees: number) => rpc(cap, "record_payment", { p_team: team, p_player: idOf(payer), p_amount_paise: rupees * 100, p_direction: "out",
    p_method: "cash", p_paid_at: new Date().toISOString(), p_note: null });
  return { cap, payer, mate, match, back, row: (page: Page) => page.getByTestId(`owes-${idOf(payer)}`) };
}
/** The one on the open tab: a player has it on My Share and on Squad. */
const details = (page: Page) => page.getByTestId("pay-back-details").filter({ visible: true });

test.describe("Paid back, on the match page", () => {
  test("to get, part paid, paid back: the captain and he see how, a teammate only how much and when", async ({ as }) => {
    const { cap, payer, mate, match, back, row } = await setUp("Back Payer " + uid(), 90);
    const page = await as(cap);
    await page.goto(`/matches/${match}`);
    const sign = row(page).getByTestId("pay-back-sign");
    await expect(sign).toHaveText("To get ₹60");
    await expect(row(page)).toContainText("Paid ₹90 upfront");
    await expect(row(page)).not.toContainText("team owes him");
    await expect(details(page)).toHaveText("Paid upfront₹90 (Ground Fee)Share₹30Still to pay back₹60");
    await expect(sign).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/^Match ID : M-/)).toBeVisible();

    await back(20);
    await page.reload();
    await expect(sign).toHaveText("To get ₹40");
    await expect(details(page)).toHaveText(`Paid upfront₹90 (Ground Fee)Share₹30Paid back₹20Date${today}ModeCashStill to pay back₹40`);

    await back(40);
    await page.reload();
    await expect(sign).toHaveText("Paid back");
    await expect(details(page)).toHaveText(`Paid upfront₹90 (Ground Fee)Share₹30Paid back₹20${today} | CashPaid back₹40${today} | Cash`);
    if (process.env.SNAP) for (const [w, colorScheme] of [[320, "light"], [390, "light"], [390, "dark"]] as const) {
      await page.setViewportSize({ width: w, height: 1400 });
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(500);
      await page.getByTestId("who-owes").screenshot({ path: `${process.env.SNAP}/real-${w}-${colorScheme}.png` });
    }
    await sign.click();
    await expect(details(page)).toHaveCount(0);
    await sign.click();
    await expect(details(page)).toHaveCount(1);

    // He himself: on My Share, and no "will collect what you're owed" once it's back.
    const his = await as(payer);
    await his.goto(`/matches/${match}`);
    await expect(his.getByTestId("my-sum")).toContainText("You paid ₹90 upfrontPaid back");
    await expect(details(his)).toContainText(`Your share₹30Paid back₹20${today} | Cash`);
    await his.goto(`/matches/${match}/split`);
    await expect(his.getByTestId("split-table")).toBeVisible();
    await expect(his.getByTestId("split-table-payback")).toHaveCount(0);

    // A teammate: how much and when, never how.
    const other = await as(mate);
    await other.goto(`/matches/${match}`);
    await openTab(other, "Squad");
    await expect(details(other)).toContainText(`Paid back₹20${today}`);
    await expect(details(other)).not.toContainText("Cash");
  });

  // Every box on the page: its left and right edge. Opening the details may push what's below down, never anything sideways.
  const edges = (page: Page) => page.evaluate(() => [...document.querySelectorAll("body *")]
    // The bottom bar slims by itself while the page scrolls.
    .filter((el) => !el.closest("[data-testid=pay-back-details], svg, [data-tabbar]") && el.getClientRects().length > 0)
    .map((el) => { const r = el.getBoundingClientRect(); return `${el.tagName} ${(el.getAttribute("aria-label") ?? el.textContent ?? "").slice(0, 24)} ${Math.round(r.left * 2)} ${Math.round(r.right * 2)}`; }));
  for (const [kind, screen] of [["phone", undefined], ["laptop with a mouse", LAPTOP]] as const) {
    test(`nothing moves sideways when it opens: ${kind}, 320 to 1280 px, long name, large amount, large text`, async ({ as }) => {
      const { cap, payer, match, back, row } = await setUp("Venkatanarasimharajuvaripeta Chakravarthy " + uid(), 299997);
      await back(12345);
      const page = await as(cap, screen), his = await as(payer, screen);
      await page.goto(`/matches/${match}`);
      await his.goto(`/matches/${match}`);
      // Room for a computer's scrollbar is kept, so its appearing can't move the page.
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter)).toBe("stable");
      for (const [p, sign, name] of [[page, row(page).getByTestId("pay-back-sign"), "row"], [his, his.getByTestId("my-sum").getByTestId("pay-back-sign"), "share"]] as const) {
        await sign.click();
        await expect(details(p)).toHaveCount(0);
        for (const large of [false, true]) {
          if (large) await p.addStyleTag({ content: "html { font-size: 125% !important; }" });
          for (const width of [320, 360, 390, 430, 768, 1024, 1280]) {
            const at = `${name}, ${width} px${large ? ", large text" : ""}`;
            await p.setViewportSize({ width, height: 844 });
            await sign.scrollIntoViewIfNeeded();
            await p.waitForTimeout(350);
            const before = await edges(p);
            await sign.click();
            await expect(details(p)).toBeVisible();
            await p.waitForTimeout(350);
            expect(await edges(p), at).toEqual(before);
            expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${at}: no sideways scrolling`).toBeLessThanOrEqual(0);
            // The details and their words stay inside the card.
            const out = await details(p).evaluate((el) => { const c = el.closest("ul, [data-testid=my-sum]")!.getBoundingClientRect();
              return [el, ...el.querySelectorAll("*")].filter((x) => { const r = x.getBoundingClientRect(); return r.left < c.left - 0.5 || r.right > c.right + 0.5 || x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== "inline"; }).length; });
            expect(out, `${at}: inside the card`).toBe(0);
            // A long name is never squeezed to a few letters a line.
            if (name === "row") expect((await row(p).locator("p").filter({ hasText: "Chakravarthy" }).first().boundingBox())!.width, `${at}: the name's width`).toBeGreaterThan(70);
            if (process.env.SNAP && !screen) await details(p).locator("xpath=ancestor::*[self::ul or @data-testid='my-sum'][1]").screenshot({ path: `${process.env.SNAP}/${name}-${width}${large ? "-large" : ""}.png` });
            await sign.click();
            await expect(details(p)).toHaveCount(0);
          }
        }
      }
    });
  }
});
