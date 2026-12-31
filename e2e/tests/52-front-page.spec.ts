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
const ready = (page: Page) => expect(page.locator("#field button")).toHaveCount(11);

test("no sideways scrolling, from a small phone to a computer", async ({ as }) => {
  const page = await as(null);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await ready(page);
    for (const at of [0, 2.4, 7.2, 8.2, 9.6]) {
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
  await menu.getByRole("link", { name: "Start a team" }).click();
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
  await scene(page, 2.35);
  const stub = page.locator("#each");
  await expect(stub).toHaveText("₹600");
  await page.getByRole("button", { name: /^Arjun: pays ₹600/ }).click();
  await expect(stub).toHaveText("₹660");
  await expect(page.locator("#paying")).toHaveText("10 paying");
  await page.getByRole("button", { name: "+ Scorer" }).click();
  await expect(stub).toHaveText("₹693");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(stub).toHaveText("₹600");
});

test("the fielders never cover the ticket, in any window size", async ({ as }) => {
  const page = await as(null);
  for (const [width, height] of [[360, 740], [900, 700], [1024, 768], [1201, 915], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await ready(page);
    await scene(page, 2.35);
    await expect(page.locator("#panel")).toHaveCSS("opacity", "1");
    await expect.poll(() => page.evaluate(() => {
      const p = document.querySelector("#panel")!.getBoundingClientRect();
      return [...document.querySelectorAll("#field button")].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom;
      }).map((b) => b.textContent);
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

test("sounds are only fetched once the visitor turns them on", async ({ as }) => {
  const page = await as(null);
  const sounds: string[] = [];
  page.on("response", (r) => { if (r.url().includes(".mp3")) sounds.push(`${r.status()}`); });
  await page.goto("/");
  await ready(page);
  await scene(page, 3.5);
  expect(sounds).toEqual([]);
  await page.getByRole("button", { name: "Sound" }).click();
  await expect.poll(() => sounds).toEqual(["200", "200", "200", "200"]);
  await expect(page.getByRole("button", { name: "Sound" })).toHaveAttribute("aria-pressed", "true");
});

test("Day/Night is this page's own: it stays after a reload, and never touches the portal's Light/Dark, nor the other way round", async ({ as }) => {
  const page = await as(null);
  const portal = () => page.evaluate(() => [localStorage.getItem("cs-theme"), document.documentElement.dataset.theme ?? null]);
  const sheet = () => page.locator("#all").evaluate((e) => getComputedStyle(e).backgroundColor);
  // A dark phone, and Dark chosen in the portal: the front page still starts by day.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("cs-theme", "dark"));
  await page.reload();
  await ready(page);
  const button = page.getByRole("button", { name: "Night mode" });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(await sheet()).toBe("rgb(243, 245, 247)");
  // Night here, Light in the portal: both stay.
  await page.evaluate(() => { localStorage.setItem("cs-theme", "light"); document.documentElement.dataset.theme = "light"; });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect.poll(sheet).toBe("rgb(13, 18, 25)");
  await expect(page.locator("h1")).toHaveCSS("color", "rgb(246, 249, 252)");
  expect(await portal()).toEqual(["light", "light"]);
  // Saved Night is there from the first paint, before any of the page's own code has run.
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("html")).toHaveAttribute("data-front", "night");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("banner").getByRole("link", { name: "Log in" }).click();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
  expect(await portal()).toEqual(["light", "light"]);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("light");
  // Opened on another page first, then the front page: still Night. And back to Day.
  await page.goto("/login");
  await page.getByRole("button", { name: "Back" }).or(page.getByRole("link", { name: "Back" })).first().click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await button.click();
  await expect.poll(sheet).toBe("rgb(243, 245, 247)");
  await page.reload();
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("the menu fits on the smallest phones: nothing overlaps or is cut off", async ({ as }) => {
  const page = await as(null);
  for (const width of [320, 360, 390, 412, 430, 820]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/");
    await ready(page);
    const boxes = await page.locator("#nav .brand, #nav nav > *").evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
    expect(boxes).toHaveLength(5);
    expect(boxes[0][0]).toBeGreaterThanOrEqual(0);
    expect(boxes[4][1], `at ${width}`).toBeLessThanOrEqual(width);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i][0], `item ${i} at ${width}`).toBeGreaterThanOrEqual(boxes[i - 1][1] - 0.5);
  }
});
