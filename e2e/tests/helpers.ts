import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test as base, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { sign } from "../stack/keys.mjs";

/** Test people from e2e/stack/seed.sql. */
export const PEOPLE = {
  amandeep: { auth: "a0000000-0000-0000-0000-000000000001", phone: "919000000001", name: "Amandeep Singh" },
  vikram: { auth: "a0000000-0000-0000-0000-000000000002", phone: "919000000002", name: "Vikram Rao" },
  rahul: { auth: "a0000000-0000-0000-0000-000000000003", phone: "919000000003", name: "Rahul Sharma" },
  kabir: { auth: "a0000000-0000-0000-0000-000000000005", phone: "919000000005", name: "Kabir Mehta" },
  neha: { auth: "a0000000-0000-0000-0000-000000000007", phone: "919000000007", name: "Neha Kapoor" },
  olivia: { auth: "a0000000-0000-0000-0000-000000000008", phone: "919000000008", name: "Olivia Dsouza" },
  admin: { auth: "a0000000-0000-0000-0000-000000000009", phone: "919000000009", name: "Admin Tester", email: "admin@cricsplit.test" },
} as const;
export type Who = keyof typeof PEOPLE | { auth: string; phone: string };

// Database connection saved by e2e/stack/up.sh (unless already set).
const pgEnv = path.join(__dirname, "..", ".run", "pg.env");
if (existsSync(pgEnv)) {
  for (const line of readFileSync(pgEnv, "utf8").split("\n")) {
    const [k, ...v] = line.split("=");
    if (k && v.join("=") && !process.env[k]) process.env[k] = v.join("=");
  }
}

const GATEWAY = "http://localhost:54321";
const SLOW = process.env.E2E_SLOW === "1";
/** Buttons show these while working; none may still be showing when a step is done. */
export const PENDING = /^([A-Z][a-z]+ing)?…$/;

const person = (who: Who) => (typeof who === "string" ? PEOPLE[who] : who);
export const tokenFor = (who: Who) => {
  const p = person(who);
  // No session id: like a test token made with the project's key (real logins always have one).
  return sign({ sub: p.auth, role: "authenticated", phone: p.phone }) as string;
};

/** Run SQL as the database owner (test setup and checks only). Returns rows as tab-separated text. */
export function sql(query: string): string {
  return execFileSync("psql", ["-d", process.env.E2E_DB ?? "cricsplit_e2e", "-Atq", "-F", "\t", "-c", query], {
    env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" },
  }).toString().trim();
}
export const sqlValue = (query: string) => sql(query).split("\n")[0] ?? "";

/** Call a database function as a person, the way the app does. */
export async function rpc<T = unknown>(who: Who, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${GATEWAY}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tokenFor(who)}`, apikey: tokenFor(who) },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Emails the app sent (the test stack's stand-in for Resend). */
export async function emailsTo(address: string): Promise<{ subject: string; text: string }[]> {
  return (await fetch(`${GATEWAY}/resend/emails?to=${encodeURIComponent(address)}`)).json();
}

/** The newest 6-digit email code sent to an address. */
export async function lastEmailCode(address: string): Promise<string> {
  const mails = await emailsTo(address);
  const m = [...mails].reverse().find((e) => /is your CricSplit email code/.test(e.subject));
  const code = m?.subject.match(/^(\d{6}) /)?.[1];
  if (!code) throw new Error(`no email code sent to ${address}`);
  return code;
}

/** A brand-new signed-up person (as Supabase Auth would create them). */
export function newPerson(name: string) {
  const auth = crypto.randomUUID();
  const phone = "9198" + String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-8);
  sql(`insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data)
       values ('${auth}', '${phone}', now(), '{"full_name":"${name}"}')`);
  return { auth, phone, name };
}

/** A short random tag, letters only: player names can't have numbers (26 Nov 2026). */
export const uid = () => Array.from({ length: 6 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");

/** A fresh team captained by `captain`, with extra players added by phone (existing people are linked). */
export async function makeTeam(captain: Who, name: string, players: { name: string; phone: string }[] = []) {
  const team = await rpc<string>(captain, "create_team", { p_name: name });
  const ids: Record<string, string> = {};
  for (const p of players) ids[p.name] = await rpc<string>(captain, "add_player", { p_team: team, p_full_name: p.name, p_phone: p.phone.replace(/^91/, "") });
  return { team, ids };
}

type Guarded = { page: Page; problems: string[] };

/** The Safari round (playwright.config.ts): Safari's engine, as an iPhone. */
export const SAFARI = process.env.E2E_BROWSER === "safari";

/** Scrolls like a wheel or a finger would. Safari's engine has no wheel on a phone. */
export async function scrollDown(page: Page, by: number) {
  if (SAFARI) await page.evaluate((y) => window.scrollBy(0, y), by);
  else await page.mouse.wheel(0, by);
}

/**
 * Two habits of Safari's engine, for the tests only; the website is the same.
 * - The test copy is plain http, where Safari drops every Secure cookie (Chrome makes an exception for localhost). Real sites are
 *   https. So a login made in the browser is kept without that one word here.
 * - A page load that starts while the last one is still busy is sometimes "cancelled": asked once more.
 */
async function forSafari(context: BrowserContext, page: Page) {
  await context.addInitScript(() => {
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
    Object.defineProperty(Document.prototype, "cookie", {
      configurable: true, get() { return cookie.get!.call(this); }, set(v: string) { cookie.set!.call(this, v.replace(/;\s*secure/i, "")); },
    });
  });
  const goto = page.goto.bind(page);
  page.goto = async (url, options) => {
    try { return await goto(url, options); } catch (e) {
      if (!/Load request cancelled|WebKit encountered an internal error|interrupted by another navigation/.test(String(e))) throw e;
      await page.waitForTimeout(300);
      return goto(url, options);
    }
  };
}

async function openAs(browser: Browser, who: Who | null, screen: object = {}): Promise<{ context: BrowserContext; guarded: Guarded }> {
  const context = await browser.newContext({ ...(test.info().project.use as object), ...screen });
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("cs-splash-seen", "1");
      // The first-time slides stay out of the way, except in the test about them.
      if (!sessionStorage.getItem("cs-tour-test")) localStorage.setItem("cs-tour-done", "1");
    } catch {}
  });
  if (who) {
    // Opening a browser as someone counts as having just logged in (the admin pages need a recent code).
    sql(`update auth.users set last_sign_in_at = now() where id = '${person(who).auth}'`);
    const access = tokenFor(who);
    const session = { access_token: access, refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800,
      user: { id: person(who).auth, aud: "authenticated", role: "authenticated" } };
    await context.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
      domain: "localhost", path: "/" }]);
  }
  const page = await context.newPage();
  if (SAFARI) await forSafari(context, page);
  const problems: string[] = [];
  // Safari reports every request that was cut off because the person moved on ("due to access control checks", or just
  // "Load failed"). A request that really fails still fails its test: what it should have shown or saved isn't there.
  const movedOn = (text: string) => SAFARI && /due to access control checks|WebKit encountered an internal error|^TypeError: Load failed$/.test(text);
  page.on("pageerror", (e) => !movedOn(e.message) && problems.push(`page error on ${new URL(page.url()).pathname}: ${e.message}`));
  page.on("console", (m) => {
    // A refused sign-up is a 500 from the login service, as with Supabase; the app explains it.
    const refusedSignup = m.location().url.includes("/auth/v1/otp") && / 500 /.test(m.text());
    // With no signal (the offline test), the browser reports every request that couldn't go out.
    const offline = /ERR_INTERNET_DISCONNECTED|Failed to fetch RSC payload/.test(m.text());
    if (m.type() === "error" && !movedOn(m.text()) && !refusedSignup && !offline && !/Download the React DevTools|favicon|Failed to load resource: the server responded with a status of (40[134]|422|429)/.test(m.text()))
      problems.push(`console error: ${m.text().slice(0, 300)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500 && r.url().startsWith("http://localhost:3100")) problems.push(`server error ${r.status()} on ${r.request().method()} ${r.url()}`);
  });
  if (SLOW) {
    // Slow phone connection: every page load and every button press waits 1.5 s.
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.url().startsWith("http://localhost:3100") && (req.headers()["rsc"] === "1" || req.method() === "POST"))
        await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
  }
  return { context, guarded: { page, problems } };
}

/**
 * `as("captain")` opens a phone-sized browser signed in as that person.
 * After every test: no button may still be stuck on "Working…", and no page may
 * have crashed or returned a server error.
 */
export const test = base.extend<{ /** `screen`: what differs from the usual phone, e.g. LAPTOP. */
  as: (who: Who | null, screen?: object) => Promise<Page> }>({
  as: async ({ browser }, use) => {
    const opened: { context: BrowserContext; guarded: Guarded }[] = [];
    await use(async (who, screen) => {
      const o = await openAs(browser, who, screen);
      opened.push(o);
      return o.guarded.page;
    });
    for (const { context, guarded } of opened) {
      if (!guarded.page.isClosed()) {
        await expect(guarded.page.getByRole("button", { name: PENDING }), "a button is stuck working").toHaveCount(0, { timeout: 15_000 });
      }
      await context.close();
      expect(guarded.problems, "page errors").toEqual([]);
    }
  },
});
export { expect };
/** A screen with a mouse, for `as(who, LAPTOP)`. */
export const LAPTOP = { isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } };
/** A computer, by its browser's name too: logged out, it gets the website's look of the public pages (src/lib/website.ts). */
export const PC = { ...LAPTOP, viewport: { width: 1440, height: 900 }, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" };

/** Click, then wait for any "Working…" on the page to finish. */
export async function press(page: Page, name: string | RegExp, opts: { exact?: boolean; nth?: number } = {}) {
  const btn = page.getByRole("button", { name, exact: opts.exact ?? typeof name === "string" });
  await (opts.nth === undefined ? btn.first() : btn.nth(opts.nth)).click();
  await expect(page.getByRole("button", { name: PENDING })).toHaveCount(0, { timeout: 15_000 });
}

/** Two-step "Are you sure?" buttons: tap, then confirm. */
export async function confirm(page: Page, label: string | RegExp, confirmLabel: string | RegExp) {
  await page.getByRole("button", { name: label, exact: typeof label === "string" }).first().click();
  await press(page, confirmLabel);
}

/** Open one of a page's tabs ("Shares", "Cost Split"...). */
export async function openTab(page: Page, name: string) {
  await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
}
/** Payments: History is a section under the payments to check (a tab until 25 Dec 2026). Shows all of it, not just the latest 3. */
export async function openHistory(page: Page) {
  const review = page.getByRole("tab", { name: /^Review/ });
  if (await review.count()) await review.click();
  const history = page.getByRole("region", { name: "History" });
  await expect(history).toBeVisible();
  const more = history.getByTestId("show-more");
  while (await more.count()) await more.click();
}
/** Open the "…" menu at the top of a team or match page. */
export async function openMore(page: Page) {
  await page.getByRole("button", { name: "More", exact: true }).click();
}

/** Opens a section that starts closed (Profile's "Your Details", a question in Help). */
export async function openFold(page: Page, title: string) {
  const fold = page.locator("details.fold").filter({ has: page.locator("summary", { hasText: title }) });
  if (!(await fold.evaluate((el: HTMLDetailsElement) => el.open))) await fold.locator("summary").click();
  await expect(fold).toHaveAttribute("open", "");
}

/** Pay, step 1 to step 2: "I've Paid" opens "How did you pay?" (Under Lights group 4). */
export async function toStep2(page: Page) {
  await page.getByRole("button", { name: "I've Paid" }).click();
  await expect(page.getByTestId("pay-step")).toHaveText("Step 2 of 2");
}

/** The slide button at the end of Pay: it says what is missing until the payment can be sent. */
export const submitButton = (page: Page) => page.getByRole("button", { name: /for review$|^Add Your Proof First$|^Choose How You Paid$|^Uploading…$/ }).last();

export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN");

/**
 * The open page fits: nothing scrolls sideways at 360, 390 and 768 px. With SNAP=<folder> it also saves pictures there,
 * light and dark, to look at.
 */
export async function fits(page: Page, name: string) {
  const before = page.viewportSize();
  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} at ${width} px`).toBeLessThanOrEqual(0);
    if (!process.env.SNAP) continue;
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width, height: Math.max(844, height) });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(process.env.SNAP, `${name}-${width}-${colorScheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: null, reducedMotion: null });
  }
  if (before) await page.setViewportSize(before);
}
