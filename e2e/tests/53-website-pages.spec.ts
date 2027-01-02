import { expect, makeTeam, PC, press, rpc, sqlValue, test, uid } from "./helpers";

const PAGES = ["/help", "/terms", "/privacy", "/licences", "/login", "/email-confirmed", "/account/confirm-change", "/check/this-is-not-a-real-statement-code", "/join/this-is-not-a-real-join-link-code"];

test("logged out on a computer: every public page has the website's look, at its own address and at any width", async ({ as }) => {
  const page = await as(null, PC);
  for (const path of PAGES) {
    await page.setViewportSize(PC.viewport);
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator(".site")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Licences" })).toBeVisible();
    for (const width of [1920, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} at ${width}`).toBe(true);
    }
  }
});

test("phones, and logged-in players on a computer, keep the app's own pages", async ({ as }) => {
  const phone = await as(null);
  for (const path of PAGES) {
    await phone.goto(path);
    await expect(phone.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(phone.locator(".site"), path).toHaveCount(0);
  }
  const player = await as("rahul", PC);
  for (const path of ["/help", "/terms", "/privacy", "/licences"]) {
    await player.goto(path);
    await expect(player.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(player.locator(".site"), path).toHaveCount(0);
  }
});

test("Help on a computer: topics, questions, search, and an address for each", async ({ as }) => {
  const page = await as(null, PC);
  await page.goto("/help");
  const open = page.getByRole("article"), topics = page.getByRole("navigation", { name: "Topics" });
  await expect(open.getByRole("heading", { name: "See what you owe" })).toBeVisible();
  await expect(open.getByRole("img")).toBeVisible();
  await open.getByRole("link", { name: /^Next:/ }).click();
  await expect(open.getByRole("heading", { name: "Pay with your UPI app" })).toBeVisible();
  await expect(page).toHaveURL(/\/help#player-pay$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/help$/);

  await page.getByRole("button", { name: "FAQs" }).click();
  await topics.getByRole("link", { name: "How is a match's cost split?" }).click();
  await expect(open.getByText(/^Each cost is shared equally/)).toBeVisible();

  await page.getByLabel("Search help").fill("cash");
  await expect(page.getByRole("status").filter({ hasText: "answers" })).toBeVisible();
  await expect(open.getByRole("heading", { name: "I paid in cash. What do I do?" })).toBeVisible();
  await page.getByLabel("Search help").fill("zzzz");
  await page.getByRole("button", { name: "Show everything" }).click();
  await expect(topics.getByRole("link", { name: "How do I pay?" })).toBeVisible();

  await page.goto("/help#captain-approve");
  await expect(open.getByRole("heading", { name: "Approve payments" })).toBeVisible();
});

test("Terms on a computer: the contents list opens a section and marks where you are", async ({ as }) => {
  const page = await as(null, PC);
  await page.goto("/terms");
  const list = page.getByRole("navigation", { name: "On this page" });
  await expect(list.locator("[aria-current]")).toHaveText("Who We Are");
  await list.getByRole("link", { name: "Fair use" }).click();
  await expect(page.getByRole("heading", { name: "Fair use" })).toBeInViewport();
  await expect(list.locator("[aria-current]")).toHaveText("Fair Use");
  await expect(list).toBeInViewport();
});

test("a join link on a computer: log in there and end up in the app's own page", async ({ as }) => {
  const name = "Website " + uid();
  const { team } = await makeTeam("amandeep", name);
  await rpc("amandeep", "share_join_link", { p_team: team });
  const code = sqlValue(`select token from team_join_links where team_id = '${team}'`);
  const page = await as(null, PC);
  await page.goto(`/join/${code}`);
  await expect(page.getByTestId("join-team")).toHaveText(name);
  await expect(page.getByText("Amandeep", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Log in to join" }).click();
  await expect(page.getByRole("heading", { name: "Log in to join your team" })).toBeVisible();
  await page.getByLabel("Mobile number").fill("12");
  await press(page, "Send code on WhatsApp");
  await expect(page.getByRole("alert").filter({ hasText: "10-digit" })).toBeVisible();
  await page.getByLabel("Mobile number").fill("95" + String(Date.now()).slice(-8));
  await press(page, "Send code on WhatsApp");
  await page.getByPlaceholder("••••••").fill("123456");
  await press(page, "Log in");
  await expect(page).toHaveURL(/\/welcome\?next=/);
  await expect(page.locator(".site")).toHaveCount(0);
  // Now logged in: Help is the app's own, straight away.
  await page.goto("/help");
  await expect(page.locator(".site")).toHaveCount(0);
});

test("Help's back arrow on a phone: the front page for a visitor, Profile for a player", async ({ as }) => {
  const visitor = await as(null);
  await visitor.goto("/help");
  await visitor.getByRole("link", { name: "Back" }).click();
  await expect(visitor).toHaveURL(/\/$/);
  const player = await as("rahul");
  await player.goto("/help");
  await player.getByRole("link", { name: "Back" }).click();
  await expect(player).toHaveURL(/\/profile$/);
});

test("Contact in the footer opens Help at Contact, on a computer and on a phone", async ({ as }) => {
  for (const screen of [PC, undefined]) {
    const page = await as(null, screen);
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name: "Contact" }).click();
    await expect(page).toHaveURL(/\/help#contact$/);
    const contact = page.getByRole("region", { name: "Contact" });
    await expect(contact.getByRole("heading", { name: "Contact" })).toBeInViewport();
    await expect(contact.getByRole("link", { name: "Request a Team" })).toHaveAttribute("href", "/teams/new");
    await expect(contact.getByRole("link", { name: "hello@cricsplit.com" }).first()).toHaveAttribute("href", "mailto:hello@cricsplit.com");
    // The same when the address is opened straight.
    await page.reload();
    await expect(contact.getByRole("heading", { name: "Contact" })).toBeInViewport();
  }
});

test("a computer's touchpad can't stretch the page past its ends; phones keep pull to refresh (owner, 2 Jan 2027)", async ({ as, browser }) => {
  const edge = (p: import("@playwright/test").Page) => p.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
  const pc = await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const page = await pc.newPage();
  for (const at of ["/", "/login", "/help"]) {
    await page.goto(`http://localhost:3100${at}`);
    expect(await edge(page)).toBe("none");
  }
  await pc.close();
  const phone = await as("rahul");
  await phone.goto("/");
  expect(await edge(phone)).toBe("auto");
});
