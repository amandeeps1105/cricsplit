// Takes the pictures for the "How CricSplit works" guide (public/guide/*.webp) from the
// local test copy with made-up players. Never uses real data.
//   npm run e2e:up && npm run guide:shots
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import sharp from "sharp";
import { sign } from "../stack/keys.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", "..", "public", "guide");
const APP = "http://localhost:3100";
const sql = (q) => execFileSync("psql", ["-d", process.env.E2E_DB ?? "cricsplit_e2e", "-Atq", "-c", q]).toString().trim();
const people = {
  captain: { sub: "a0000000-0000-0000-0000-000000000001", phone: "919000000001" },
  player: { sub: "a0000000-0000-0000-0000-000000000003", phone: "919000000003" },
};

const team = sql("select id from teams where name = 'Office XI'");
const finalized = sql(`select id from matches where team_id = '${team}' and status = 'finalized' order by match_date desc limit 1`);
let draft = sql(`select id from matches where team_id = '${team}' and status = 'draft' order by match_date desc limit 1`);
if (!draft) throw new Error("Office XI needs a draft match: restart the stack with npm run e2e:up");
// Something In Review for the captain's Payments screen.
if (sql(`select count(*) from payments where team_id = '${team}' and status = 'claimed'`) === "0") {
  const rahul = sql(`select id from profiles where auth_user_id = '${people.player.sub}'`);
  sql(`insert into payments (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player)
       values ('${team}', '${rahul}', 30000, 'in', 'upi', 'phonepe', '${String(Date.now()).slice(-12)}', 'claimed', now(), '${rahul}', true)`);
}

const shots = [
  { id: "player-owe", who: "player", url: `/teams/${team}`, clip: { top: 0, height: 682 } },
  // The QR code step (paying by QR, 28 Nov 2026), not the summary card above it.
  { id: "player-pay", who: "player", pad: 14, url: `/teams/${team}/pay`,
    el: (p) => p.locator("section").filter({ has: p.getByTestId("pay-qr") }).first() },
  // Section T: the payment screenshot added (a made-up "payment successful" picture).
  { id: "player-utr", who: "player", square: ".ground-sheet", pad: 14, url: `/teams/${team}/pay`, before: async (p) => {
      // The made-up screenshot shows the same amount as the QR code's ticket and the Submit button.
      const ticket = p.locator("section").filter({ has: p.getByTestId("pay-qr") }).first();
      const amount = (await ticket.innerText()).match(/Amount\s*(₹[\d,.]+)/i)?.[1];
      if (!amount) throw new Error("No amount on the QR code's ticket");
      await p.getByRole("button", { name: "I've Paid" }).click();
      await p.getByRole("radio", { name: "PhonePe" }).click();
      await p.getByTestId("proof-input").first().setInputFiles({ name: "upi.png", mimeType: "image/png", buffer: await paidPicture(amount) });
      await p.getByTestId("proof-done").waitFor();
    },
    el: (p) => p.locator("section").filter({ hasText: "How did you pay?" }).first() },
  { id: "player-form", who: "player", square: "#form", url: "/profile", before: async (p) => {
      await p.locator("#form > summary").click();
      await p.waitForTimeout(600);
    },
    el: (p) => p.locator("#form") },
  { id: "captain-match", who: "captain", url: `/teams/${team}/matches/new`, clip: { top: 0, height: 700 } },
  // Who paid, the split tabs with ⓘ, the summary line and the shares (10 Dec 2026).
  { id: "captain-cost", who: "captain", url: `/matches/${draft}/expenses/new`, before: async (p) => {
      // What it was for and the amount come first, on one screen; Next waits for both (25 Dec 2026).
      await p.getByRole("button", { name: "Ground Fee", exact: true }).click();
      await p.getByLabel("Amount").fill("1200");
      await p.getByRole("button", { name: "Next", exact: true }).click();
      if (!(await p.getByTestId("player-shares").evaluate((el) => el.open))) await p.getByTestId("player-shares").locator("summary").click();
      await p.waitForTimeout(700);
      await p.evaluate(() => window.scrollTo(0, 0));
    },
    from: (p) => p.getByText("Who paid for it?", { exact: true }), clip: { height: 760 } },
  { id: "captain-finalize", who: "captain", url: `/matches/${finalized}`, clip: { top: 0, height: 760 } },
  // Help → "How is a match's cost split?": the match as a table (11 Dec 2026).
  // A wider screen so the whole table fits in the picture (no cut-off columns).
  { id: "faq-split-table", who: "player", url: `/matches/${finalized}/split`, before: async (p, night) => {
      await p.setViewportSize({ width: 1000, height: 1600 });
      await p.addStyleTag({ content: `[data-testid='split-table'] { position: absolute !important; left: 16px; z-index: 50; width: max-content !important; max-width: none !important; }
        [data-testid='split-table'] .overflow-x-auto { overflow: visible !important; }
        html, body { background: ${night ? "#121821" : "#ffffff"} !important; background-image: none !important; }` });
    },
    el: (p) => p.getByTestId("split-table") },
  { id: "captain-approve", who: "captain", square: ".ground-sheet", url: `/teams/${team}/payments`, clip: { top: 378, height: 454 } },
  // The squad: cards with the Verified tick and the ⋮ menu (2 Dec 2026), from the top of the list.
  { id: "captain-team", who: "captain", url: `/teams/${team}/players`, from: (p) => p.locator("ul").first(), gap: 6, clip: { height: 690 } },
];

/** A plain "payment successful" picture for the Help screenshot step (no real app's look). */
async function paidPicture(amount) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1480"><rect width="720" height="1480" fill="#f4f7f5"/>
    <circle cx="360" cy="420" r="110" fill="#1f8a4c"/><path d="M305 420l40 40 80-85" stroke="#fff" stroke-width="22" fill="none"/>
    <text x="360" y="640" font-size="88" text-anchor="middle" font-family="sans-serif" font-weight="700">${amount}</text>
    <text x="360" y="720" font-size="38" text-anchor="middle" font-family="sans-serif" fill="#555">Paid successfully</text>
    <text x="360" y="860" font-size="30" text-anchor="middle" font-family="sans-serif" fill="#777">UTR ${Date.now()}</text></svg>`;
  return (await import("sharp")).default(Buffer.from(svg)).png().toBuffer();
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
// Every picture by day and by night (owner, 29 Dec 2026): <id>.webp and <id>-night.webp.
for (const night of [false, true]) for (const s of shots) {
  const who = people[s.who];
  const token = sign({ sub: who.sub, role: "authenticated", phone: who.phone });
  const session = { access_token: token, refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800,
    user: { id: who.sub, aud: "authenticated", role: "authenticated" } };
  const ctx = await browser.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 2, colorScheme: night ? "dark" : "light", reducedMotion: "reduce" });
  await ctx.addInitScript(() => { try { sessionStorage.setItem("cs-splash-seen", "1"); localStorage.setItem("cs-tour-done", "1"); } catch {} });
  await ctx.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  await page.goto(APP + s.url);
  await page.waitForLoadState("networkidle");
  if (s.before) await s.before(page, night);
  // Hide the bottom tab bar and anything pinned to the bottom so it doesn't cover the content.
  await page.addStyleTag({ content: "nav[aria-label='Main'], [data-bottom-bar] { display: none !important; }" });
  // The QR code in a guide picture must never be scannable: the test UPI ID is made up, but a real
  // person could own it, and a player scanning Help would pay him (paying by QR, 3 Dec 2026).
  await page.addStyleTag({ content: "[data-testid='pay-qr'] img { filter: blur(7px) !important; }" });
  // Help draws its own rounded frame around a picture: corners of the page's own inside it look like a second edge (owner, 29 Dec 2026).
  if (s.square) await page.addStyleTag({ content: `${s.square} { border-radius: 0 !important; }` });
  let png;
  if (s.el) {
    await s.el(page).waitFor();
    // Pictures drawn in the page (the QR code) need a moment.
    await page.waitForTimeout(400);
    // `pad`: leave the page's own margin around it.
    const b = s.pad ? await s.el(page).evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; }) : null;
    png = b ? await page.screenshot({ fullPage: true, clip: { x: b.x - s.pad, y: b.y - s.pad, width: b.width + 2 * s.pad, height: b.height + 2 * s.pad } })
      : await s.el(page).screenshot();
  } else if (s.from) {
    const box = await s.from(page).boundingBox();
    png = await page.screenshot({ fullPage: true, clip: { x: 0, y: Math.max(0, box.y - (s.gap ?? 16)), width: 412, height: s.clip.height } });
  } else {
    png = await page.screenshot({ clip: { x: 0, y: s.clip.top, width: 412, height: s.clip.height } });
  }
  await sharp(png).resize({ width: 760 }).webp({ quality: 78 }).toFile(path.join(OUT, `${s.id}${night ? "-night" : ""}.webp`));
  console.log("saved", s.id, night ? "night" : "day");
  await ctx.close();
}
await browser.close();
