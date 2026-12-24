// How long each screen takes to open fresh (first paint and biggest item), on a simulated 4G connection
// (local test copy, made-up players), and whether any screen scrolls sideways.
//   npm run e2e:up && node e2e/perf/pages.mjs
import { chromium, devices } from "playwright";
import { sign } from "../stack/keys.mjs";
import { execSync } from "node:child_process";

const APP = "http://localhost:3100";
const sql = (q) => execSync(`psql -tA -d ${process.env.E2E_DB ?? "cricsplit_e2e"} -c "${q}"`).toString().trim();
// WHO=3 opens the pages as Rahul, a player who owes (his Pay screen has the QR code). ONLY=Pay,Payments: just those pages.
const sub = `a0000000-0000-0000-0000-00000000000${process.env.WHO ?? 1}`;
const team = process.env.WHO ? sql("select id from teams where name = 'Office XI' order by created_at limit 1") : sql(`select id from teams where captain_id = (select id from profiles where auth_user_id = '${sub}') and closed_at is null order by created_at, id limit 1`);
const match = sql(`select id from matches where team_id = '${team}' order by created_at, id limit 1`);
const draft = sql(`select id from matches where team_id = '${team}' and status = 'draft' order by created_at, id limit 1`);
const PAGES = {
  Home: "/dashboard", Teams: "/teams", Team: `/teams/${team}`, Squad: `/teams/${team}/players`, Match: `/matches/${match}`,
  Collect: `/teams/${team}/payments`, Pay: `/teams/${team}/pay`, Payments: "/payments", Profile: "/profile", Help: "/help",
  Notifications: "/notifications", Activity: "/activity", "New match": `/teams/${team}/matches/new`, "New team": "/teams/new", Split: `/matches/${match}/split`,
  "Add cost": `/matches/${draft}/expenses/new`, "Edit match": `/matches/${draft}/edit`, Ask: `/teams/${team}/playing/new`,
};
// WHO=9 is the admin: his own pages instead (counted as just logged in, or they'd ask for a code).
if (process.env.WHO === "9") {
  sql(`update auth.users set last_sign_in_at = now() where id = '${sub}'`);
  for (const k of Object.keys(PAGES)) delete PAGES[k];
  Object.assign(PAGES, {
    Admin: "/admin", Players: "/admin/players", "Admin teams": "/admin/teams", "Admin matches": "/admin/matches", "Admin activity": "/admin/activity",
    Messages: "/admin/messages", Announcement: "/admin/announcements", Reports: "/admin/reports", Requests: "/admin/team-requests",
    Logins: "/admin/logins", Switches: "/admin/switches",
  });
}
// MORE=1: the smaller pages (account, legal, not found) instead.
if (process.env.MORE) {
  for (const k of Object.keys(PAGES)) delete PAGES[k];
  Object.assign(PAGES, {
    Welcome: "/welcome", Report: `/report?match=${match}`, "Your logins": "/profile/logins", "Your reports": "/profile/reports", "Delete account": "/profile/delete",
    "Change number": "/profile/number", Terms: "/terms", Privacy: "/privacy", Licences: "/licences", "Join link": `/join/${"x".repeat(24)}`, "Check link": `/check/${"x".repeat(24)}`,
    "Email confirmed": "/email-confirmed?status=confirmed", "Confirm number": "/account/confirm-change?t=x", "Not found": "/nothing-here",
  });
}
const session = { access_token: sign({ sub, role: "authenticated", phone: `91900000000${process.env.WHO ?? 1}` }), refresh_token: "e2e", token_type: "bearer",
  expires_in: 31536000, expires_at: 4102444800, user: { id: sub, aud: "authenticated", role: "authenticated" } };
const rounds = Number(process.env.ROUNDS ?? 5);
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const b = await chromium.launch();
console.log("screen          first paint   biggest item   (ms, median of " + rounds + ", fresh browser each time)");
const only = process.env.ONLY?.split(",");
for (const [name, path] of Object.entries(PAGES).filter(([n]) => !only || only.includes(n))) {
  const fcp = [], lcp = [];
  let sideways = false;
  for (let r = 0; r < rounds; r++) {
    const ctx = await b.newContext({ ...devices["Pixel 7"], serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      try { sessionStorage.setItem("cs-splash-seen", "1"); localStorage.setItem("cs-tour-done", "1"); } catch {}
      window.__lcp = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await ctx.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 100, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 });
    await page.goto(APP + path, { waitUntil: "networkidle" });
    const m = await page.evaluate(() => ({
      fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0, lcp: window.__lcp,
      sideways: document.documentElement.scrollWidth > window.innerWidth }));
    fcp.push(m.fcp); lcp.push(m.lcp); sideways ||= m.sideways;
    await ctx.close();
  }
  console.log(name.padEnd(16), String(Math.round(median(fcp))).padStart(10), String(Math.round(median(lcp))).padStart(14), sideways ? "   SCROLLS SIDEWAYS" : "");
}
await b.close();
