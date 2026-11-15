// How long a tap on each bottom tab takes until something useful is on screen, and until the
// page's real content is there, on a simulated 4G connection (local test copy, made-up players).
//   npm run e2e:up && node e2e/perf/tabs.mjs
import { chromium, devices } from "playwright";
import { sign } from "../stack/keys.mjs";

const APP = "http://localhost:3100";
const sub = "a0000000-0000-0000-0000-000000000001";
const session = { access_token: sign({ sub, role: "authenticated", phone: "919000000001" }), refresh_token: "e2e", token_type: "bearer",
  expires_in: 31536000, expires_at: 4102444800, user: { id: sub, aud: "authenticated", role: "authenticated" } };
// What "the real content is there" looks like on each tab.
const TABS = [
  { name: "Teams", href: "/teams", ready: (p) => p.getByRole("heading", { name: /teams/i }).first() },
  { name: "Payments", href: "/payments", ready: (p) => p.getByRole("heading", { name: /payments/i }).first() },
  { name: "Profile", href: "/profile", ready: (p) => p.getByRole("button", { name: /log out/i }) },
  { name: "Home", href: "/dashboard", ready: (p) => p.getByText(/You owe/).first() },
];

const b = await chromium.launch();
const ctx = await b.newContext({ ...devices["Pixel 7"], serviceWorkers: "block" });
await ctx.addInitScript(() => { try { sessionStorage.setItem("cs-splash-seen", "1"); localStorage.setItem("cs-tour-done", "1"); localStorage.setItem("cs-install-hidden-until", String(Date.now() + 9e9)); } catch {} });
await ctx.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 100, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 });
await page.goto(APP + "/dashboard");
await page.waitForLoadState("networkidle");

const rounds = Number(process.env.ROUNDS ?? 5);
const result = Object.fromEntries(TABS.map((t) => [t.name, { change: [], content: [] }]));
for (let r = 0; r < rounds; r++) {
  for (const t of TABS) {
    await page.waitForTimeout(1500); // a person looks at the screen for a moment
    const nav = page.locator("nav[aria-label='Main']").getByRole("link", { name: t.name, exact: true });
    const start = Date.now();
    await nav.click();
    // Something on screen changes: the new address, or a page outline.
    await page.waitForFunction((href) => location.pathname === href || !!document.querySelector("[data-skeleton]"), t.href, { polling: 10 });
    result[t.name].change.push(Date.now() - start);
    await t.ready(page).waitFor({ state: "visible" });
    result[t.name].content.push(Date.now() - start);
  }
}
if (process.env.SHOW) console.log(JSON.stringify(result)); // every sample
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log("tab        screen changes   content ready   (ms, median of " + rounds + ")");
for (const t of TABS) console.log(t.name.padEnd(10), String(median(result[t.name].change)).padStart(10), String(median(result[t.name].content)).padStart(15));
await b.close();
