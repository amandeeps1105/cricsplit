// Side-by-side pictures: the app (rendered in a browser with react-native-web) next to the
// website, both from the local test copy with made-up players. Never uses real data.
// How to run: mobile/preview/README.md.
//   node mobile/preview/shots.mjs [out-dir] [only-these-ids...]
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { sign } from "../../e2e/stack/keys.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEBAPP = process.env.PREVIEW_DIR ?? "/tmp/webapp";
const SITE = "http://localhost:3100";
const APP = "http://localhost:8099";
const OUT = process.argv[2] ?? "/tmp/preview";
const ONLY = process.argv.slice(3);
const W = 412, H = Number(process.env.PREVIEW_HEIGHT ?? 2600);
const sql = (q) => execFileSync("psql", ["-d", process.env.E2E_DB ?? "cricsplit_e2e", "-Atq", "-c", q]).toString().trim();

const people = {
  captain: { sub: "a0000000-0000-0000-0000-000000000001", phone: "919000000001" },
  player: { sub: "a0000000-0000-0000-0000-000000000003", phone: "919000000003" },
  kabir: { sub: "a0000000-0000-0000-0000-000000000005", phone: "919000000005" },
  admin: { sub: "a0000000-0000-0000-0000-000000000009", phone: "919000000009" },
};
// The admin pages open within 30 minutes of a fresh code (a fresh sign-in counts).
sql(`update auth.users set last_sign_in_at = now() where id = '${people.admin.sub}'`);
// The browser tests may have asked old apps to update; the preview is always "new enough".
sql("update public.app_config set min_supported_version = '0.0.0', latest_version = '0.0.0'");
const team = sql("select id from teams where name = 'Office XI'");
const finalized = sql(`select id from matches where team_id = '${team}' and status = 'finalized' order by match_date desc limit 1`);
// A "Who's playing" question for the preview (W28): one per run, so the pictures match.
const playing = sql(`with del as (delete from availability_questions where opponent = 'Preview XI'),
  q as (insert into availability_questions (team_id, opponent, venue, match_date, start_time, needed, reply_by, created_by)
    select id, 'Preview XI', 'Sector 21 Ground', (now() at time zone 'Asia/Kolkata')::date + 4, '07:30', 11, now() + interval '3 days', captain_id from teams where id = '${team}' returning id, team_id),
  a as (insert into availability_answers (question_id, player_id, answer)
    select q.id, m.player_id, (array['in','maybe','out'])[1 + (row_number() over (order by m.player_id))::int % 3] from q join team_members m on m.team_id = q.team_id
    where m.status = 'active' limit 4)
  select id from q`);
const draft = sql(`select id from matches where team_id = '${team}' and status = 'draft' order by match_date desc limit 1`);
// An archived match with adjustments (made by the browser tests), if there is one.
const adjusted = sql(`select m.id from matches m join teams t on t.id = m.team_id join profiles p on p.id = t.captain_id
  where p.auth_user_id = '${people.kabir.sub}' and exists (select 1 from match_adjustments a where a.match_id = m.id) order by m.created_at desc limit 1`);
const expense = draft ? sql(`select id from expenses where match_id = '${draft}' limit 1`) : "";

/** id, who, the app's path, the website's path. */
export const SCREENS = [
  ["home", "captain", "/home", "/dashboard"],
  ["teams", "player", "/teams", "/teams"],
  ["team", "captain", `/team/${team}`, `/teams/${team}`],
  ["team-player", "player", `/team/${team}`, `/teams/${team}`],
  ["squad", "captain", `/team/${team}/squad`, `/teams/${team}/players`],
  ["notifications", "player", "/notifications", "/notifications"],
  ["profile", "captain", "/profile", "/profile"],
  ["match-new", "captain", `/team/${team}/match/new`, `/teams/${team}/matches/new`],
  ["match-draft", "captain", `/match/${draft}`, `/matches/${draft}`],
  ["match-final", "captain", `/match/${finalized}`, `/matches/${finalized}`],
  ["match-player", "player", `/match/${finalized}`, `/matches/${finalized}`],
  ["match-edit", "captain", `/match/${draft}/edit`, `/matches/${draft}/edit`],
  ["cost-new", "captain", `/match/${draft}/cost/new`, `/matches/${draft}/expenses/new`],
  ["cost-edit", "captain", `/match/${draft}/cost/${expense}`, `/matches/${draft}/expenses/${expense}`],
  ["payments-tab", "player", "/payments", "/payments"],
  ["payments-tab-captain", "captain", "/payments", "/payments"],
  ["pay", "player", `/team/${team}/pay`, `/teams/${team}/pay`],
  ["pay-collector", "captain", `/team/${team}/pay`, `/teams/${team}/pay`],
  ["adjustments", "kabir", `/match/${adjusted}`, `/matches/${adjusted}`],
  ["help", "player", "/help", "/help"],
  ["admin", "admin", "/admin", "/admin"],
  ["privacy", "player", "/legal/privacy", "/privacy"],
  ["terms", "player", "/legal/terms", "/terms"],
  ["splash", "player", "/home", "/", { splash: true }],
  ["tip-shares", "captain", `/match/${finalized}`, `/matches/${finalized}`, { tap: "What is waived, reduced and paid?" }],
  ["tip-form", "captain", "/profile", "/profile", { tap: "What is Form?" }],
  ["skeleton-home", "captain", "/home", "/dashboard", { slow: true }],
  ["skeleton-team", "captain", `/team/${team}`, `/teams/${team}`, { slow: true }],
  ...["players", "teams", "matches", "activity", "messages", "logins", "announcements"].map((x) => [`admin-${x}`, "admin", `/admin?s=${x}`, `/admin/${x}`]),
  ["number", "player", "/account/number", "/profile/number"],
  ["delete", "player", "/account/delete", "/profile/delete"],
  ["login", "visitor", "/login", "/login"],
  ["playing", "captain", `/playing/${playing}`, `/playing/${playing}`],
  ["playing-player", "player", `/playing/${playing}`, `/playing/${playing}`],
  ["playing-new", "captain", `/team/${team}/playing/new`, `/teams/${team}/playing/new`],
  ["match-from", "captain", `/team/${team}/match/new?from=${playing}`, `/teams/${team}/matches/new?from=${playing}`],
  ["match-repeat", "captain", `/team/${team}/match/new?repeat=1`, `/teams/${team}/matches/new?repeat=1`],
  ["team-payments", "captain", `/team/${team}/payments`, `/teams/${team}/payments`],
];

// The exported web app, with every path falling back to index.html (one-page app).
const types = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".png": "image/png", ".ttf": "font/ttf", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let f = path.join(WEBAPP, decodeURIComponent(new URL(req.url, APP).pathname));
  if (!existsSync(f) || statSync(f).isDirectory()) f = path.join(WEBAPP, "index.html");
  res.writeHead(200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" });
  createReadStream(f).pipe(res);
}).listen(8099);

function session(who) {
  const p = people[who];
  const token = sign({ sub: p.sub, role: "authenticated", phone: p.phone, exp: 4102444800 });
  return { access_token: token, refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800,
    user: { id: p.sub, aud: "authenticated", role: "authenticated", phone: p.phone } };
}

async function shoot(browser, url, who, scheme, isApp, splash = false, slow = false, tapLabel = null) {
  const ctx = await browser.newContext({ viewport: splash ? { width: W, height: 860 } : { width: W, height: H }, deviceScaleFactor: 2, colorScheme: scheme,
    reducedMotion: splash ? "no-preference" : "reduce", isMobile: true, hasTouch: true });
  // A visitor (Log in, Welcome): no session at all.
  const raw = who === "visitor" ? null : JSON.stringify(session(who));
  await ctx.addInitScript(([raw, splash]) => {
    try {
      // The opening animation only when it's the picture being taken (the app's 10-minute rule: lib/splash.ts).
      if (!splash) { sessionStorage.setItem("cs-splash-seen", "1"); localStorage.setItem("cs-preview-no-splash", "1"); }
      localStorage.setItem("cs-tour-done", "1");
      if (raw) localStorage.setItem("sb-localhost-auth-token", raw);
    } catch { /* ignore */ }
  }, [raw, splash]);
  if (raw) await ctx.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(raw).toString("base64url"), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  // The loading outline (skeleton): hold the app's database answers back for a while.
  // Only the screen's own reads (the login check must answer, or nothing shows at all).
  if (slow && isApp) await page.route(/rest\/v1\/(teams|matches|team_members|payments|rpc\/(player_dues|team_roster|team_dues|my_activity|team_match_progress|current_announcement))/,
    (r) => setTimeout(() => r.continue().catch(() => {}), 6000));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto((isApp ? APP : SITE) + url);
  if (slow && isApp) {
    await page.waitForTimeout(2500);
  } else if (splash) {
    // Mid-animation: the ball split, the name up, the tagline coming in.
    await page.waitForTimeout(isApp ? 3600 : 3000);
  } else {
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(isApp ? 1500 : 500);
    // An ⓘ tip opened (same label on the website and in the app).
    if (tapLabel) { await page.getByLabel(tapLabel).first().click(); await page.waitForTimeout(500); }
  }
  const png = await page.screenshot({ fullPage: !isApp && !splash });
  if (errors.length) console.log("  errors:", errors.slice(0, 3).join(" | "));
  await ctx.close();
  return png;
}

async function label(png, text) {
  const img = sharp(png).resize({ width: 600 });
  const { height } = await img.metadata().then(async () => sharp(await img.toBuffer()).metadata());
  const body = await img.toBuffer();
  const svg = Buffer.from(`<svg width="600" height="56"><rect width="600" height="56" fill="#0b0f14"/><text x="20" y="37" font-family="sans-serif" font-size="24" font-weight="700" fill="#fff">${text}</text></svg>`);
  return sharp({ create: { width: 600, height: height + 56, channels: 3, background: "#fff" } })
    .composite([{ input: svg, top: 0, left: 0 }, { input: body, top: 56, left: 0 }]).png().toBuffer();
}

/** Crop the app picture to its content (it's taken on a tall screen). */
async function trimBottom(png) {
  return sharp(png).trim({ background: "#f4f5f7", threshold: 6 }).toBuffer().catch(() => png);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const [id, who, appPath, sitePath, opts] of SCREENS) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  if (appPath.includes("//") || appPath.endsWith("/")) { console.log("skip", id, "(no test data)"); continue; }
  for (const scheme of ["light", "dark"]) {
    if (scheme === "dark" && process.env.PREVIEW_DARK !== "1") continue;
    const splash = Boolean(opts?.splash);
    const app = await label(await shoot(browser, appPath, who, scheme, true, splash, Boolean(opts?.slow), opts?.tap), opts?.slow ? "App (loading)" : "App");
    const site = await label(await shoot(browser, sitePath, who, scheme, false, splash, false, opts?.tap), "Website");
    const [a, s] = await Promise.all([sharp(app).metadata(), sharp(site).metadata()]);
    const h = Math.max(a.height, s.height);
    await sharp({ create: { width: 1240, height: h, channels: 3, background: "#d0d5dd" } })
      .composite([{ input: app, top: 0, left: 0 }, { input: site, top: 0, left: 640 }])
      .resize({ width: 1240 }).jpeg({ quality: 82 }).toFile(path.join(OUT, `${id}-${scheme}.jpg`));
    console.log("saved", id, scheme);
  }
}
await browser.close();
server.close();
void trimBottom;
void here;
