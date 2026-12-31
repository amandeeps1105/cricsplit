import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";

/**
 * The public front page (owner, 31 Dec 2026): one match told as you scroll. The test browser has no graphics chip: the 3D
 * ground starts and may give way to the pictures while a test runs. Everything on top must work with both.
 */

/** Scrolls to a scene (0 = the first; 2.4 = 40% through the third) and lets the page catch up. */
async function scene(page: Page, at: number) {
  await page.evaluate((t) => {
    const s = [...document.querySelectorAll<HTMLElement>(".fp main > section")][Math.floor(t)].getBoundingClientRect();
    window.scrollTo({ top: s.top + scrollY + (t % 1) * s.height, behavior: "instant" });
  }, at);
}
const ready = (page: Page) => expect(page.locator("#field button")).toHaveCount(16);   // as many as the visitor can ask for; only those who played show

test("no sideways scrolling, from a small phone to a computer", async ({ as }) => {
  const page = await as(null);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await ready(page);
    for (const at of [0, 1.3, 2.6, 7.2, 8.5]) {
      await scene(page, at);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `scene ${at} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("log in and start a team lead where they should, and the page works again on coming back; the footer's links", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  const footer = page.getByRole("contentinfo");
  for (const [name, to] of [["Help", "/help"], ["Privacy", "/privacy"], ["Terms", "/terms"]]) await expect(footer.getByRole("link", { name })).toHaveAttribute("href", to);
  await expect(footer.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:hello@cricsplit\.com/);
  await expect(footer.getByText("iOS and Android apps coming soon")).toBeVisible();

  const menu = page.getByRole("banner");
  await menu.getByRole("link", { name: "Request a team" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fteams%2Fnew/);
  await expect(page.getByRole("heading", { name: "Log in to start a team" })).toBeVisible();
  await page.goBack();
  await ready(page);   // the page starts again after leaving it
  await menu.getByRole("link", { name: "Log in" }).click();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
});

test("the captain's demo: waive a player, add a cost, and the shares follow; start over", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await scene(page, 2.6);
  const stub = page.locator("#each"), row = (name: string) => page.locator("#costs").getByRole("button", { name });
  await expect(stub).toHaveText("₹600");   // the umpire and the balls have joined the ground
  await page.getByRole("button", { name: /^Arjun: pays ₹600/ }).click();
  await expect(stub).toHaveText("₹660");
  await expect(page.locator("#togo")).toHaveText("10");
  await row("Lunch").click();
  await expect(stub).toHaveText("₹825");
  await expect(page.locator("#bill")).toHaveText("₹8,250");
  await row("Lunch").click();
  await page.getByRole("button", { name: /^Arjun: waived/ }).click();
  await expect(page.getByRole("button", { name: /^Arjun: didn't play/ })).toBeVisible();
  await expect(stub).toHaveText("₹660");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(stub).toHaveText("₹600");
  await expect(page.locator("#togo")).toHaveText("11");
});

test("the first screen: your own ground cost and players, shared to the last rupee; the scoreboard makes room while you type", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  const each = page.locator("#start [data-each]"), score = page.locator("#score");
  await expect(each).toHaveText("₹400");
  await page.getByLabel("Ground cost").fill("5000");
  await expect(score).toBeHidden();
  await page.getByRole("textbox", { name: "Players" }).fill("16");
  await page.getByRole("textbox", { name: "Players" }).press("Enter");
  await expect(score).toBeVisible();
  await expect(page.getByLabel("Ground cost")).toHaveValue("5,000");
  await expect(each).toHaveText("₹312");
  await expect(page.locator("#start").getByText("About")).toBeVisible();   // ₹5,000 by 16 leaves ₹8: some pay a rupee more
  await expect(page.locator("#bill")).toHaveText("₹5,000");
  await page.getByRole("button", { name: "One player fewer" }).click();
  await expect(page.locator("#togo")).toHaveText("15");
  // Nobody can break it: no players and no money go back to something that works
  await page.getByRole("textbox", { name: "Players" }).fill("0");
  await page.getByRole("textbox", { name: "Players" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Players" })).toHaveValue("11");
  await page.getByRole("button", { name: "₹200 more" }).click();
  await scene(page, 2.6);
  await expect(page.locator("#field button:visible")).toHaveCount(11);
  const shares = await page.locator("#field button:visible i").allTextContents();
  expect(shares).toHaveLength(11);
  expect(shares.reduce((a, t) => a + Number(t.replace(/\D/g, "")), 0)).toBe(7400);   // 5,200 + 1,100 + 1,100
});

test("the players never cover the ticket or each other, in any window size", async ({ as }) => {
  const page = await as(null);
  for (const [width, height] of [[360, 640], [360, 740], [390, 844], [900, 700], [1024, 768], [1201, 915], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await ready(page);
    for (let i = 11; i < 16; i++) await page.getByRole("button", { name: "One player more" }).click();
    await scene(page, 2.6);
    await expect(page.locator("#field button:visible")).toHaveCount(16);
    await expect(page.locator("#panel")).toHaveCSS("opacity", "1");
    await expect.poll(() => page.evaluate(() => {
      const hit = (a: DOMRect, b: DOMRect) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
      const ticket = document.querySelector("#panel")!.getBoundingClientRect(), tags = [...document.querySelectorAll("#field button i")].map((i) => ({ who: i.parentElement!.textContent, box: i.getBoundingClientRect() }));
      return tags.filter((t, i) => hit(t.box, ticket) || tags.some((u, j) => j > i && hit(t.box, u.box))).map((t) => t.who);
    }), { message: `${width}x${height}` }).toEqual([]);
  }
});

test("the player's and the captain's demos: pay by UPI, approve, remind", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await scene(page, 4.45);
  const phone = page.locator("#phone");
  await phone.getByRole("button", { name: "I've Paid" }).click();
  await expect(phone.getByRole("button", { name: "Submit for review" })).toBeDisabled();
  await phone.getByRole("button", { name: /Add the payment screenshot/ }).click();
  await phone.getByRole("button", { name: "Submit for review" }).press("Enter");
  await expect(phone.getByText("In Review")).toBeVisible();

  await scene(page, 5.4);
  await expect(page.getByText("of ₹6,600 collected")).toBeVisible();
  await page.getByRole("button", { name: "Not received" }).click();
  for (const name of ["Deepak", "Imran", "Karan"]) {
    await expect(page.locator("#deck").getByText(`From ${name}, vs Home XI`)).toBeVisible();
    await page.getByRole("button", { name: "Approve" }).click();
  }
  await page.getByRole("button", { name: "Remind on WhatsApp" }).click();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Every rupee is in.")).toBeVisible();
  await expect(page.locator("#inn")).toHaveText("₹6,600");
});

test("Form changes with how late you pay; every feature can be searched", async ({ as }) => {
  const page = await as(null);
  await page.goto("/");
  await ready(page);
  await scene(page, 6.35);
  await expect(page.getByText("Exceptional")).toBeVisible();
  await page.getByRole("button", { name: "Always chased" }).click();
  await expect(page.getByText("Slow", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /See all \d+ features/ }).click();
  await page.getByRole("searchbox", { name: "Search the features" }).fill("treasurer");
  await expect(page.getByText("Appoint a treasurer")).toBeVisible();
  await expect(page.getByText("Delete your account")).toBeHidden();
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

test("no sounds: nothing to switch on, and none are fetched", async ({ as }) => {
  const page = await as(null);
  const sounds: string[] = [];
  page.on("request", (r) => { if (r.url().includes(".mp3")) sounds.push(r.url()); });
  await page.goto("/");
  await ready(page);
  await scene(page, 3.5);
  await expect(page.getByRole("button", { name: "Sound" })).toHaveCount(0);
  expect(sounds).toEqual([]);
});
