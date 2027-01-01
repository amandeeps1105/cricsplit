import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";

/** The public front page (owner, 31 Dec 2026): one match and its money, told as you scroll, on a picture of the team's own ground. */

/** Scrolls to a scene (0 = the first; 2.45 = 45% through the third) and lets the page catch up. */
async function scene(page: Page, at: number) {
  await page.evaluate((t) => {
    const s = [...document.querySelectorAll<HTMLElement>(".fp main > section")][Math.floor(t)].getBoundingClientRect();
    window.scrollTo({ top: s.top + scrollY + (t % 1) * s.height, behavior: "instant" });
  }, at);
}
/** One of the six steps after the split: Share, Pay, Approve, Remind, Again, All in. */
async function step(page: Page, name: string) {
  await scene(page, 3.05);
  const button = page.getByRole("group", { name: "The six steps" }).getByRole("button", { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-current", "step");
}
const ready = (page: Page) => expect(page.locator("#field .man:not(.rival)")).toHaveCount(11);

test("no sideways scrolling, from a small phone to a computer", async ({ as }) => {
  const page = await as(null);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await ready(page);
    for (const at of [0, 1.3, 2.45, 3.4, 4.4, 5.2, 6.4]) {
      await scene(page, at);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `scene ${at} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("log in and request a team lead where they should, and the page works again on coming back; the footer's links", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  const footer = page.getByRole("contentinfo");
  for (const [name, to] of [["Help", "/help"], ["Contact", "/help#contact"], ["Privacy", "/privacy"], ["Terms", "/terms"]]) await expect(footer.getByRole("link", { name })).toHaveAttribute("href", to);
  await expect(footer.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:hello@cricsplit\.com/);
  await expect(footer.getByText("iOS and Android apps coming soon")).toBeVisible();
  await expect(footer.getByRole("link", { name: "CricSplit, back to the top" })).toBeVisible();
  await expect(page.getByText("Engineered by")).toHaveCount(0);
  await expect(page.getByText("Creator of CricSplit")).toBeVisible();

  const menu = page.getByRole("banner");
  await menu.getByRole("link", { name: "Request a team" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fteams%2Fnew/);
  await expect(page.getByRole("heading", { name: "Log in to start a team" })).toBeVisible();
  await page.goBack();
  await ready(page);   // the page starts again after leaving it
  await menu.getByRole("link", { name: "Log in" }).click();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
});

test("the first screen: what the ground cost and how many played decide the share", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  const each = page.locator("#start [data-each]"), score = page.locator("#score"), players = page.getByRole("textbox", { name: "Players" });
  await expect(each).toHaveText("₹400");
  await page.getByLabel("Ground cost").fill("5000");
  await players.fill("16");
  await players.press("Enter");
  await expect(score).toBeVisible();
  await expect(page.getByLabel("Ground cost")).toHaveValue("5,000");
  await expect(each).toHaveText("₹312");
  await expect(page.locator("#start").getByText("About")).toBeVisible();   // ₹5,000 by 16 leaves ₹8: some pay a rupee more
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Won by 4 runs. Now collect ₹5,000 from 16 players.");
  await page.getByRole("button", { name: "One player fewer" }).click();
  await expect(page.locator("#togo")).toHaveText("15");
  // Nobody can break it: no players goes back to eleven
  await players.fill("0");
  await players.press("Enter");
  await expect(players).toHaveValue("11");
});

test("the captain's demo: waive a player, take the umpire off, and the shares follow; start over", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await scene(page, 2.5);
  const each = page.locator("#each");
  await expect(each).toHaveText("₹600");
  await page.getByRole("button", { name: /^Arjun: pays ₹600/ }).click();
  await expect(each).toHaveText("₹660");
  await expect(page.locator("#togo")).toHaveText("10");
  await page.locator("#costs").getByRole("button", { name: /Umpire/ }).click();
  await expect(each).toHaveText("₹550");
  await expect(page.locator("#costs button")).toHaveCount(3);   // no food: a waiver in the app doesn't cover it
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(each).toHaveText("₹600");
});

test("never more than eleven on the field: the others share the bill from the bench, and it adds up", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  for (let i = 11; i < 13; i++) await page.getByRole("button", { name: "One player more" }).click();
  await scene(page, 2.5);
  await expect(page.locator("#field .man:not(.rival):visible")).toHaveCount(11);
  const bench = page.locator("#subs button:visible");
  await expect(bench).toHaveCount(2);
  await expect(page.locator("#bill")).toHaveText("₹6,600");
  const sum = async () => (await page.locator("#field .man:not(.rival) i, #subs button:visible i").allTextContents()).reduce((a, t) => a + Number(t.replace(/\D/g, "")), 0);
  expect(await sum()).toBe(6600);
  await page.getByRole("button", { name: /^Aman: pays/ }).click();
  await expect(bench.first()).toContainText("Waived");
  await expect(page.locator("#togo")).toHaveText("12");
  expect(await sum()).toBe(6600);
});

test("the players never cover the bill or each other, in any window size", async ({ as }) => {
  const page = await as(null);
  for (const [width, height] of [[360, 640], [360, 740], [360, 800], [390, 844], [900, 700], [1024, 768], [1201, 915], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await ready(page);
    await scene(page, 2.5);
    await expect(page.locator("#panel")).toHaveCSS("opacity", "1");
    await expect.poll(() => page.evaluate(() => {
      const hit = (a: DOMRect, b: DOMRect) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
      const bill = document.querySelector("#panel")!.getBoundingClientRect(), tags = [...document.querySelectorAll("#field .man:not(.rival) i")].map((i) => ({ who: i.parentElement!.textContent, box: i.getBoundingClientRect() }));
      return tags.filter((t, i) => hit(t.box, bill) || tags.some((u, j) => j > i && hit(t.box, u.box))).map((t) => t.who);
    }), { message: `${width}x${height}` }).toEqual([]);
  }
});

test("the six steps: share, pay by UPI, approve, refuse, reminders, and all in", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await step(page, "Share");
  await page.getByRole("button", { name: "Share dues with the team" }).press("Enter");
  await expect(page.getByText("Shared with 10 players")).toBeVisible();
  await expect(page.locator("#wa0")).toContainText("To Arjun");

  await step(page, "Pay");
  const phone = page.locator("#phone");
  await phone.getByRole("button", { name: "I've Paid" }).click();
  await expect(phone.getByRole("button", { name: "Submit for review" })).toBeDisabled();
  await phone.getByRole("button", { name: /Add the Payment Screenshot/ }).click();
  await phone.getByRole("button", { name: "Submit for review" }).press("Enter");
  await expect(phone.getByText("In Review")).toBeVisible();

  await step(page, "Approve");
  await expect(page.locator("#got")).toHaveText("₹600");
  await expect(page.locator("#deck").getByText("From Arjun, vs Home XI")).toBeVisible();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await expect(page.locator("#got")).toHaveText("₹1,200");
  await expect(page.locator("#deck").getByText("From Deepak, vs Home XI")).toBeVisible();
  await page.getByRole("button", { name: "Not received" }).click();
  await expect(page.locator("#got")).toHaveText("₹1,200");   // refused: still owed

  await step(page, "Remind");
  await expect(page.locator("#wa3")).toContainText("Reminder: ₹600");
  await step(page, "All In");
  await expect(page.locator("#got")).toHaveText("₹6,600");
  await expect(page.getByText("Chased down.")).toBeVisible();
});

test("back to top, from the end of the page", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.getByRole("contentinfo").getByRole("link", { name: "Back to top" }).click();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 15_000 }).toBe(0);
});

test("Form changes with how late you pay; every feature can be searched", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await scene(page, 4.4);
  await expect(page.getByText("Exceptional")).toBeVisible();
  await page.getByRole("button", { name: "Always chased" }).click();
  await expect(page.getByText("Slow", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /See All \d+ Features/ }).click();
  await page.getByRole("searchbox", { name: "Search the features" }).fill("treasurer");
  await expect(page.locator("#list").getByText("Appoint a treasurer")).toBeVisible();
  await expect(page.locator("#list").getByText("Delete your account")).toBeHidden();
});

test("no logo intro on the front page, nor after it; it still greets a first visit elsewhere", async ({ browser }) => {
  // A phone that has never opened CricSplit (the other tests skip the intro).
  const fresh = async () => (await browser.newContext({ serviceWorkers: "block" })).newPage();
  const page = await fresh();
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator(".splash")).toBeHidden();
  await ready(page);
  await page.goto("/login", { waitUntil: "commit" });
  await expect(page.getByLabel("Mobile number")).toBeVisible();
  await expect(page.locator(".splash")).toBeHidden();
  await page.context().close();
  const other = await fresh();
  await other.goto("/login", { waitUntil: "commit" });
  await expect(other.locator(".splash")).toBeVisible();
  await other.context().close();
});

test("search engines and shared links: title, picture and the list of pages, open without logging in", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await expect(page).toHaveTitle(/CricSplit: split cricket match costs/);
  const picture = await page.locator('meta[property="og:image"]').getAttribute("content");
  const res = await page.request.get(new URL(picture!).pathname, { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/jpeg");
  const map = await page.request.get("/sitemap.xml", { maxRedirects: 0 });
  expect(map.status()).toBe(200);
  expect(await map.text()).toContain("/help</loc>");
});

test("sounds are only fetched once the visitor turns them on", async ({ as }) => {
  const page = await as(null);
  const sounds: string[] = [];
  page.on("response", (r) => { if (r.url().includes(".mp3")) sounds.push(`${r.status()}`); });
  await page.goto("/");
  await ready(page);
  await scene(page, 3.5);
  expect(sounds).toEqual([]);
  await page.getByRole("button", { name: "Sound" }).click();
  await expect.poll(() => sounds).toEqual(["200", "200", "200", "200", "200"]);
  await expect(page.getByRole("button", { name: "Sound" })).toHaveAttribute("aria-pressed", "true");
});

test("when the browser can't start sound, the button goes back to off and a tap tries again", async ({ as }) => {
  const page = await as(null);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as { noSpeaker: boolean };
    w.noSpeaker = true;
    const real = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      return w.noSpeaker ? Promise.reject(new DOMException("Failed to start the audio device", "InvalidStateError")) : real.call(this);
    };
  });
  await page.goto("/");
  await ready(page);
  const sound = page.getByRole("button", { name: "Sound" });
  const loaded = page.waitForResponse((r) => r.url().includes("stumps") && r.url().endsWith(".mp3"));
  await sound.click();
  await loaded;
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await page.evaluate(() => { (window as unknown as { noSpeaker: boolean }).noSpeaker = false; });
  await sound.click();
  await page.waitForTimeout(500);
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
