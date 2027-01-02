import { PDFDocument, rgb, setCharacterSpacing, setLineWidth, setStrokingColor, setTextRenderingMode, TextRenderingMode, type Color, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { formatRupees } from "./money/split";
import { STATEMENT_LOGO_PNG_BASE64 } from "./statement-logo";
import {
  backNote, dueFirst, playerStatus, totalLine, whoGetsTheMoney, withPayers, type SplitRow, type StatementPlayer, type StatementSplit, type Tone,
} from "./statement-view";

/**
 * The match PDF ("statement"). Built on the server from what the database returns for the admin (admin_match_statement,
 * and the saved split): names and amounts only, never numbers, UPI IDs or UTRs. Pure: give it the data and the files.
 *
 * Look (owner, 2 Jan 2027, "The Scorecard"): the website's Day colours, font and stadium, nothing else. Page 1 says who has
 * paid, page 2 ("Every Player's Split") why each share is what it is. A bigger squad gets tighter rows; only when the
 * tightest don't fit does a table go on to another page.
 *
 * Everything is measured in the design's own pixels: a page is 794 × 1123, from the top left.
 */

export interface StatementData {
  ref: string;
  token: string;
  /** "M-4H9X2C" / "T-7KQ3P" (owner, 9 Dec 2026); added by the server, not part of the stored statement. */
  match_short_id?: string | null;
  team_short_id?: string | null;
  issued_at: string;
  team_name: string;
  match_date: string;
  opponent: string | null;
  venue: string | null;
  finalized_at: string | null;
  first_finalized_at?: string | null;
  /** Each player (see StatementPlayer in statement-view.ts for upfront, pay-backs and how each payment was made). */
  players: StatementPlayer[];
  total_paise: number;
  collected_paise: number;
  left_paise: number;
}

/** The website's font, Urbanist (400 to 700); it has no ₹, which comes from our own one-letter font. And the day stadium. */
export interface StatementFiles { light: Uint8Array; medium: Uint8Array; semi: Uint8Array; bold: Uint8Array; rupee: Uint8Array; stadium: Uint8Array }

// The website's Day colours (globals.css).
const hex = (h: number) => rgb(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
const C = {
  ink: hex(0x0b0f14), muted: hex(0x4d5a69), line: hex(0xe3e7ec), edge: hex(0xdfe4ea), band: hex(0xeef1f4), box: hex(0xf3f6f8), white: rgb(1, 1, 1),
  pitch: hex(0x09754a), owe: hex(0xb3261e), gold: hex(0x875700),
};
const TONE: Record<Tone, Color> = { paid: C.pitch, due: C.owe, owes: C.gold, waived: C.gold, own: C.ink };

const PW = 794, PH = 1123;
const S = 595.28 / PW;      // design pixels to PDF points
const L = 60, R = PW - 60;  // side margins
const W = R - L;
const FOOT = 1003;          // nothing but the footer below this on page 1
const FOOT2 = 1050;         // and on the split pages

const IST = "Asia/Kolkata";
const longDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(new Date(iso + "T12:00:00+05:30"))
    .replace(/^(\w+) /, "$1, ");
const day = (iso: string) => longDay(iso).replace(/^\w+, /, "");
const dayTime = (iso: string) => {
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: IST }).format(new Date(iso)).replace(/\s/g, " ").toLowerCase();
  const date = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: IST }).format(new Date(iso));
  return `${day(date)}, ${time}`;
};

type Face = "light" | "medium" | "semi" | "bold";
interface Style { face?: Face; color?: Color; right?: boolean; max?: number; track?: number }

/** Measures and draws, taking the ₹ sign from its own font. Sizes and places are design pixels; `cy` is the line's middle. */
class Pen {
  private has: Set<number>;
  constructor(private fonts: Record<Face, PDFFont>, private rupee: PDFFont) { this.has = new Set(fonts.medium.getCharacterSet()); }
  /** Runs of one font each; characters the font doesn't have become "?". */
  private runs(text: string, face: Face) {
    const out: { font: PDFFont; text: string }[] = [];
    for (const ch of text) {
      const [font, c] = ch === "₹" ? [this.rupee, ch] : [this.fonts[face], this.has.has(ch.codePointAt(0)!) ? ch : "?"];
      const last = out[out.length - 1];
      if (last && last.font === font) last.text += c;
      else out.push({ font, text: c });
    }
    return out;
  }
  width(text: string, size: number, face: Face = "medium", track = 0) {
    return this.runs(text, face).reduce((w, r) => w + r.font.widthOfTextAtSize(r.text, size) + track * [...r.text].length, 0);
  }
  /** Shortens text with "…" to fit the width. */
  fit(text: string, size: number, max: number, face: Face = "medium", track = 0) {
    if (this.width(text, size, face, track) <= max) return text;
    const t = [...text];
    while (t.length > 1 && this.width(t.join("") + "…", size, face, track) > max) t.pop();
    return t.join("").trimEnd() + "…";
  }
  /** Splits text into lines that fit the width; `first` is less room on the first line. A word that is too long is cut. */
  lines(text: string, size: number, max: number, face: Face = "medium", track = 0, first = 0) {
    const out: string[] = [];
    let cur = "";
    for (const word of text.split(/\s+/)) {
      const t = cur ? `${cur} ${word}` : word;
      const room = max - (out.length === 0 ? first : 0);
      if (cur && this.width(t, size, face, track) > room) { out.push(cur); cur = word; } else cur = t;
    }
    if (cur) out.push(cur);
    return out.map((l) => this.fit(l, size, max, face, track));
  }
  text(page: PDFPage, text: string, x: number, cy: number, size: number, o: Style = {}) {
    const face = o.face ?? "medium", track = o.track ?? 0;
    const t = o.max ? this.fit(text, size, o.max, face, track) : text;
    let cx = o.right ? x - this.width(t, size, face, track) + track : x;
    if (track) page.pushOperators(setCharacterSpacing(track * S));
    for (const r of this.runs(t, face)) {
      // Our ₹ has one weight: in heavier text it gets a thin outline so it matches the digits.
      const heavy = r.font === this.rupee ? { light: 0, medium: 0, semi: 0.028, bold: 0.05 }[face] : 0;
      if (heavy) page.pushOperators(setTextRenderingMode(TextRenderingMode.FillAndOutline), setLineWidth(size * S * heavy), setStrokingColor(o.color ?? C.ink));
      page.drawText(r.text, { x: cx * S, y: (PH - cy - size * 0.35) * S, size: size * S, font: r.font, color: o.color ?? C.ink });
      if (heavy) page.pushOperators(setTextRenderingMode(TextRenderingMode.Fill));
      cx += r.font.widthOfTextAtSize(r.text, size) + track * [...r.text].length;
    }
    if (track) page.pushOperators(setCharacterSpacing(0));
  }
}

const rect = (page: PDFPage, x: number, top: number, width: number, height: number, color: Color) =>
  page.drawRectangle({ x: x * S, y: (PH - top - height) * S, width: width * S, height: height * S, color });
const rule = (page: PDFPage, top: number, color: Color = C.line, thick = 1) => rect(page, L, top - thick / 2, W, thick, color);
/** A box with round corners (top ones only if `flat`). */
function round(page: PDFPage, x: number, top: number, w: number, h: number, r: number, color: Color, o: { edge?: Color; flat?: boolean } = {}) {
  const foot = o.flat ? `V ${h} H 0` : `V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r}`;
  page.drawSvgPath(`M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} ${foot} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`,
    { x: x * S, y: (PH - top) * S, scale: S, color, ...(o.edge ? { borderColor: o.edge, borderWidth: 1 } : { borderWidth: 0 }) });
}

interface Kit { pdf: PDFDocument; pen: Pen; stadium: PDFImage; logo: PDFImage; qr: PDFImage; d: StatementData; split: StatementSplit; feet: ((page: string) => void)[] }

export async function buildStatementPdf(d: StatementData, split: StatementSplit, checkUrl: string, files: StatementFiles): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`CricSplit statement ${d.ref}`);
  pdf.setSubject(versus(d));
  pdf.setProducer("CricSplit");
  pdf.setCreator("CricSplit");
  const [light, medium, semi, bold, rupee] = await Promise.all([files.light, files.medium, files.semi, files.bold, files.rupee].map((f) => pdf.embedFont(f, { subset: true })));
  const qr = await pdf.embedPng(await QRCode.toBuffer(checkUrl, { errorCorrectionLevel: "M", margin: 0, width: 300, color: { dark: "#0b0f14", light: "#ffffff" } }));
  const logo = await pdf.embedPng(Uint8Array.from(atob(STATEMENT_LOGO_PNG_BASE64), (c) => c.charCodeAt(0)));
  const stadium = await pdf.embedJpg(files.stadium);
  const kit: Kit = { pdf, pen: new Pen({ light, medium, semi, bold }, rupee), stadium, logo, qr, d, split, feet: [] };
  whoPaid(kit);
  everySplit(kit);
  kit.feet.forEach((f, i) => f(`Page ${i + 1} of ${kit.feet.length}`));
  return pdf.save();
}

const versus = (d: StatementData) => (d.opponent ? `${d.team_name} vs ${d.opponent}` : d.team_name);

/** A new page: the day sky across the top, the logo and number on it, and the white sheet from `sheet` down. */
function newPage({ pdf, pen, stadium, logo, d }: Kit, sheet: number, lift: number): PDFPage {
  const page = pdf.addPage([PW * S, PH * S]);
  const h = (PW * stadium.height) / stadium.width;
  page.drawImage(stadium, { x: 0, y: (PH + lift - h) * S, width: PW * S, height: h * S });
  rect(page, 0, sheet + 30, PW + 2, PH - sheet - 28, C.white);
  round(page, 0, sheet, PW, 60, 30, C.white, { flat: true });
  page.drawImage(logo, { x: L * S, y: (PH - 76) * S, width: 32 * S, height: 32 * S });
  pen.text(page, "CricSplit", L + 43, 60, 18, { face: "bold" });
  pen.text(page, "Match statement", R, 52, 13, { color: C.muted, right: true });
  pen.text(page, d.ref, R, 70, 13, { face: "semi", right: true });
  return page;
}

/* ---- Page 1: who has paid ---- */

function whoPaid(kit: Kit) {
  const { pen, qr, d, split, feet } = kit;
  const everyone = withPayers(d.players, split);
  const people = dueFirst(everyone);
  const owed = people.some((p) => !p.collector && (p.owed_paise ?? 0) > 0);

  // The costs: up to six side by side, more go on to a second line.
  const lines = Math.max(1, Math.ceil(split.columns.length / 6));
  const per = Math.ceil(split.columns.length / lines);
  const extra = (lines - 1) * 90;
  // Up to about 17 players the floodlights show; a bigger squad gets a lower sky and keeps comfortable rows.
  const tall = (FOOT - 322 - 236 - extra) / (people.length + 1) >= 25;
  // A long name is made smaller, then goes on two lines.
  const track = (size: number) => -size * 0.0275;
  const vs = d.opponent ? `vs ${d.opponent}` : "";
  const nameW = (size: number) => pen.width(d.team_name, size, "bold", track(size)) + (vs ? size * 0.24 + pen.width(vs, size, "light", track(size)) : 0);
  const size = [40, 37, 34, 31, 28].find((s) => nameW(s) <= W);
  const two = !size && !!vs;
  const sheet = (tall ? 322 : 205) + (two ? 34 : 0);

  let page = newPage(kit, sheet, tall ? 52 - (two ? 34 : 0) : 20);
  const ty = tall ? 134 : 122;
  const ts = size ?? 32;
  pen.text(page, d.team_name, L - 1, ty, ts, { face: "bold", track: track(ts), max: W });
  if (vs) {
    pen.text(page, vs, two ? L - 1 : L - 1 + pen.width(d.team_name, ts, "bold", track(ts)) + ts * 0.24, two ? ty + 36 : ty, ts,
      { face: "light", color: C.muted, track: track(ts), max: two ? W : undefined });
  }
  pen.text(page, [longDay(d.match_date), d.venue].filter(Boolean).join(", "), L, ty + 39 + (two ? 34 : 0), 16, { max: W });

  // The money.
  const due = d.left_paise > 0;
  pen.text(page, "Total cost", L, sheet + 38, 13, { color: C.muted });
  const total = formatRupees(d.total_paise);
  const big = pen.width(total, 42, "semi", -1.4) <= 196 ? 42 : 30;
  pen.text(page, total, L, sheet + 69, big, { face: "semi", track: big === 42 ? -1.4 : -0.8 });
  pen.text(page, "Paid", L + 210, sheet + 54, 13, { color: C.muted });
  pen.text(page, formatRupees(d.collected_paise), L + 210, sheet + 77, 24, { face: "semi", color: C.pitch, track: -0.5 });
  pen.text(page, "Still owed", R, sheet + 54, 13, { color: C.muted, right: true });
  pen.text(page, due ? formatRupees(d.left_paise) : "Nothing", R, sheet + 77, 24, { face: "semi", color: due ? C.owe : C.pitch, track: -0.5, right: true });

  // What it was spent on: the longer the bar, the more it cost (the smallest keep room for their words).
  for (let l = 0; l < lines; l++) {
    const costs = split.columns.slice(l * per, (l + 1) * per);
    const top = sheet + 121 + l * 90;
    let x = L;
    barWidths(costs.map((c) => c.amount), W - 10 * (costs.length - 1)).forEach((w, i) => {
      round(page, x, top, w, 4, 2, C.ink);
      pen.text(page, costs[i].label, x, top + 22, 13, { color: C.muted, max: w - 3 });
      pen.text(page, formatRupees(costs[i].amount), x, top + 43, 16, { face: "semi", max: w });
      pen.text(page, `by ${costs[i].paidBy}`, x, top + 61, 12, { color: C.muted, max: w });
      x += w + 10;
    });
  }

  // The players, who still owes first.
  let y = sheet + 218 + extra;
  let rest = people;
  for (let first = true; ; first = false) {
    if (!first) {
      page = newPage(kit, 176, 40);
      pen.text(page, `${versus(d)}, continued`, L - 1, 123, 24, { face: "bold", track: -0.5, max: W });
      y = 219;
    }
    const top = y + 17;
    const rh = Math.min(38, Math.max(18, (FOOT - top) / (rest.length + 1)));
    const n = Math.min(rest.length, Math.floor((FOOT - top) / rh + 0.001) - 1);
    pen.text(page, `${d.players.length} PLAYERS`, L, y, 11.5, { face: "bold", track: 0.5 });
    pen.text(page, "SHARE", R, y, 11.5, { face: "bold", track: 0.5, right: true });
    const now = rest.slice(0, n);
    rest = rest.slice(n);
    now.forEach((p, i) => playerRow(page, pen, p, top + i * rh, rh, owed));
    const end = top + now.length * rh;
    if (rest.length === 0) {
      const fs = Math.min(15, Math.max(11.5, rh * 0.52));
      rule(page, end, C.ink, 1.5);
      rule(page, end + rh, C.ink, 1.5);
      pen.text(page, "Total", L, end + rh / 2, fs, { face: "bold" });
      pen.text(page, totalLine(everyone), L + 210, end + rh / 2, fs, { color: C.muted });
      pen.text(page, total, R, end + rh / 2, fs, { face: "bold", right: true });
    } else rule(page, end);
    footer(page);
    if (rest.length === 0) return;
  }

  function footer(on: PDFPage) {
    feet.push((n) => {
      on.drawImage(qr, { x: L * S, y: (PH - 1085) * S, width: 62 * S, height: 62 * S });
      pen.text(on, "Scan to check this statement", L + 78, 1045, 13, { face: "semi" });
      pen.text(on, `Payments as on ${dayTime(d.issued_at)}`, L + 78, 1064, 13, { color: C.muted });
      pen.text(on, [d.match_short_id && `Match ${d.match_short_id}`, d.team_short_id && `Team ${d.team_short_id}`].filter(Boolean).join(", "), R, 1045, 13, { color: C.muted, right: true });
      pen.text(on, n, R, 1064, 13, { color: C.muted, right: true });
    });
  }
}

/** Widths in proportion to the amounts, none under 84 (or an equal part when there are many). */
function barWidths(amounts: number[], room: number) {
  const least = Math.min(84, room / amounts.length);
  const small = new Set<number>();
  for (;;) {
    const left = room - small.size * least;
    const sum = amounts.reduce((t, a, i) => t + (small.has(i) ? 0 : a), 0);
    const w = amounts.map((a, i) => (small.has(i) ? least : sum > 0 ? (left * a) / sum : least));
    const under = w.findIndex((x, i) => !small.has(i) && x < least - 0.01);
    if (under < 0) return w;
    small.add(under);
  }
}

function playerRow(page: PDFPage, pen: Pen, p: StatementPlayer, top: number, rh: number, someoneIsOwed: boolean) {
  const fs = Math.min(15, Math.max(11.5, rh * 0.52));
  const ts = fs * 0.833;
  const cy = top + rh / 2;
  const { tag, tone, detail } = playerStatus(p, someoneIsOwed);
  const sx = L + 210;
  const tagW = pen.width(tag, ts, "bold", 0.35);
  rule(page, top);
  pen.text(page, p.name, L, cy, fs, { face: "semi", max: 190 });
  if (tone === "due") {
    const h = Math.min(22, rh - 3);
    round(page, sx - 8, cy - h / 2, tagW + 16, h, 4, C.owe);
    pen.text(page, tag, sx, cy, ts, { face: "bold", track: 0.35, color: C.white });
  } else {
    const tick = tone === "paid" ? 20 : 0;
    if (tick) page.drawSvgPath("M 0.9 5.2 L 4.3 8.5 L 11.6 0.9", { x: sx * S, y: (PH - cy + 4.9) * S, scale: S, borderColor: C.pitch, borderWidth: 2.4 });
    pen.text(page, tag, sx + tick, cy, ts, { face: "bold", track: 0.35, color: TONE[tone] });
  }
  const amount = formatRupees(p.share_paise);
  pen.text(page, amount, R, cy, fs, { face: tone === "due" ? "bold" : "semi", right: true, color: tone === "due" ? C.owe : tone === "waived" ? C.muted : C.ink });
  const dx = Math.max(L + 346, sx + tagW + 30);
  const max = R - pen.width(amount, fs, "semi") - 14 - dx;
  const said = detail.find((t) => pen.width(t, fs) <= max) ?? detail[detail.length - 1];
  if (said) pen.text(page, said, dx, cy, fs, { color: C.muted, max });
}

/* ---- Page 2: every player's split ---- */

/** More costs than the page is wide: the smallest become one "Other costs" column (each is still explained under the table). */
function foldCosts(split: StatementSplit, keep: number): StatementSplit {
  if (split.columns.length <= keep) return split;
  const small = new Set(split.columns.map((c, i) => ({ i, a: c.amount })).sort((a, b) => a.a - b.a).slice(0, split.columns.length - keep + 1).map((x) => x.i));
  const big = split.columns.map((_, i) => i).filter((i) => !small.has(i));
  const label = `${small.size} other costs`;
  return {
    ...split,
    columns: [...big.map((i) => split.columns[i]), { label, paidBy: "", amount: [...small].reduce((t, i) => t + split.columns[i].amount, 0) }],
    rows: split.rows.map((r) => {
      const its = [...small].map((i) => r.cells[i]);
      const amount = its.every((c) => c.amount === null) ? null : its.reduce((t, c) => t + (c.amount ?? 0), 0);
      const mark = its.some((c) => c.mark === "reduced") || (its.some((c) => c.mark) && amount) ? "reduced" as const : its.find((c) => c.mark)?.mark ?? null;
      return { ...r, cells: [...big.map((i) => r.cells[i]), { amount, mark }] };
    }),
  };
}

const gets = (r: SplitRow) => (r.net > 0 ? formatRupees(r.net) : r.net < 0 ? `gets ${formatRupees(-r.net)}` : "–");

/** Column widths for the table at one letter size, or null if they don't fit. */
function columns(pen: Pen, s: StatementSplit, fs: number) {
  const pad = 11, hs = fs * 0.85;
  const word = (t: string) => Math.max(...t.toUpperCase().split(/\s+/).map((x) => pen.width(x, hs, "bold", 0.5)));
  const widest = (texts: string[], face: Face = "medium") => Math.max(...texts.map((t) => pen.width(t, fs, face)));
  const name = Math.min(150, Math.max(70, widest(s.rows.map((r) => r.name), "semi"))) + 12;
  const costs = s.columns.map((c, i) => Math.max(widest([formatRupees(c.amount)], "bold"), Math.min(72, word(c.label)),
    ...s.rows.map((r) => Math.max(pen.width(r.cells[i].amount === null ? "–" : formatRupees(r.cells[i].amount!), fs), r.cells[i].mark ? pen.width(r.cells[i].mark!, fs * 0.85, "semi") : 0))) + pad);
  const sum = formatRupees(s.columns.reduce((t, c) => t + c.amount, 0));
  const share = Math.max(widest([sum], "bold"), word("Share")) + pad;
  const upfront = Math.max(widest([sum], "bold"), word("Upfront")) + pad;
  const pay = Math.max(widest(s.rows.map(gets), "semi"), pen.width("TO PAY", hs, "bold", 0.5), ...s.rows.map((r) => pen.width(backNote(r), fs * 0.85))) + 8;
  const all = [name, ...costs, share, upfront, pay];
  const spare = W - all.reduce((a, b) => a + b, 0);
  if (spare < 0) return null;
  // What's left over is shared out, so a match with one cost isn't squeezed to one side.
  const each = spare / (all.length - 1);
  const widths = all.map((w, i) => (i === 0 ? w : w + each));
  const rights: number[] = [];
  widths.reduce((x, w) => { rights.push(x + w); return x + w; }, L);
  return { fs, hs, widths, rights };
}

function everySplit(kit: Kit) {
  const { pen, d, feet } = kit;
  let s = kit.split;
  let cols: ReturnType<typeof columns> = null;
  for (let keep = s.columns.length; !cols; keep--) {
    s = foldCosts(kit.split, keep);
    for (const fs of [13.5, 12.5, 11.5]) { cols ??= columns(pen, s, fs); }
    if (keep <= 2) cols ??= columns(pen, s, 9);
    if (keep <= 1) break;
  }
  if (!cols) throw new Error("The split table doesn't fit");
  const { fs: fs0, hs, widths, rights } = cols;

  const heads = ["Player", ...s.columns.map((c) => c.label), "Share", "Upfront", "To pay"]
    .map((h, i) => pen.lines(h.toUpperCase(), hs, widths[i] - 9, "bold", 0.5).slice(0, 3));
  const headH = 30 + (Math.max(...heads.map((h) => h.length)) - 1) * hs * 1.15;
  const notes = [["How to read a row.", "Share minus upfront is what a player has to pay, or gets back."], ["Who gets the money.", whoGetsTheMoney(kit.split)]];

  /** The box and the notes at one letter size: how high they are, and a way to draw them. */
  const under = (bs: number) => {
    const lh = bs * 1.45, gap = bs * 0.64, tx = L + 182;
    const how = kit.split.how.map((h) => ({ t: pen.lines(h.title, bs, 146, "semi"), b: pen.lines(h.text, bs, R - 22 - tx) }));
    const boxH = 54 + how.reduce((t, h) => t + Math.max(h.t.length, h.b.length) * lh + gap, 0) + 12;
    const said = notes.map(([a, b]) => { const first = pen.width(`${a} `, bs, "semi"); return { a, first, b: pen.lines(b, bs, W, "medium", 0, first) }; });
    const height = boxH + 18 + said.reduce((t, n) => t + n.b.length * lh + 7, 0);
    return { bs, lh, gap, tx, how, boxH, said, height };
  };
  const drawUnder = (page: PDFPage, top: number, u: ReturnType<typeof under>) => {
    round(page, L, top, W, u.boxH, 14, C.box, { edge: C.edge });
    pen.text(page, "How each cost was split", L + 22, top + 32, 19, { face: "bold", track: -0.3 });
    let y = top + 54;
    for (const h of u.how) {
      h.t.forEach((l, i) => pen.text(page, l, L + 22, y + u.lh * (i + 0.5), u.bs, { face: "semi" }));
      h.b.forEach((l, i) => pen.text(page, l, u.tx, y + u.lh * (i + 0.5), u.bs));
      y += Math.max(h.t.length, h.b.length) * u.lh + u.gap;
    }
    y = top + u.boxH + 18;
    for (const n of u.said) {
      pen.text(page, n.a, L, y + u.lh / 2, u.bs, { face: "semi" });
      n.b.forEach((l, i) => pen.text(page, l, i === 0 ? L + n.first : L, y + u.lh * (i + 0.5), u.bs, { color: C.muted }));
      y += n.b.length * u.lh + 7;
    }
  };

  // The roomiest rows and words that fit one page; if none do, the words get a page of their own.
  const top = 204 + headH;
  const rowsN = s.rows.length + 1;
  const tries = [[35, 28, 14], [32, 24, 13], [27, 19, 12.5]].flatMap(([from, to, bs]) =>
    Array.from({ length: (from - to) * 2 + 1 }, (_, i) => ({ rh: from - i / 2, u: under(bs) })));
  const one = tries.find((t) => top + rowsN * t.rh + 18 + t.u.height <= FOOT2);
  const rh = one?.rh ?? Math.min(35, Math.max(20, (FOOT2 - top) / rowsN));

  let rest = s.rows;
  for (;;) {
    const page = start("Every Player's Split");
    const n = Math.min(rest.length, Math.floor((FOOT2 - top) / rh + 0.001) - 1);
    const now = rest.slice(0, n);
    rest = rest.slice(n);
    const last = rest.length === 0;
    const end = table(page, now, last);
    if (!last) continue;
    if (one) drawUnder(page, end + 18, one.u);
    else drawUnder(start("How It Was Split"), 212, under(14));
    return;
  }

  function start(title: string) {
    const page = newPage(kit, 176, 40);
    pen.text(page, title, L - 1, 123, 34, { face: "bold", track: -0.9 });
    feet.push((n) => {
      pen.text(page, `${versus(d)}, ${day(d.match_date)}`, L, 1072, 13, { color: C.muted, max: W - 100 });
      pen.text(page, n, R, 1072, 13, { color: C.muted, right: true });
    });
    return page;
  }

  /** Draws the heading, these rows and (on the last page) the total. Returns where it ends. */
  function table(page: PDFPage, rows: SplitRow[], last: boolean) {
    const shareAt = s.columns.length + 1;
    const small = rh >= 27;                       // room for "waived" under an amount; else the gold amount says it
    const fs = Math.min(fs0, Math.max(11, rh * 0.56));
    const ss = fs * 0.85;
    const height = headH + (rows.length + (last ? 1 : 0)) * rh;
    round(page, rights[shareAt] - widths[shareAt] + 4, 204, widths[shareAt], height, 8, C.band, { flat: true });
    const at = (i: number) => (i === 0 ? L : i === rights.length - 1 ? R : rights[i]);
    const put = (i: number, t: string, cy: number, o: Style = {}, under = "", underColor: Color = C.gold, underFace: Face = "semi") => {
      if (under && small) {
        pen.text(page, t, at(i), cy - fs * 0.48, fs, { ...o, right: true });
        pen.text(page, under, at(i), cy + fs * 0.58, ss, { color: underColor, face: underFace, right: true });
      } else pen.text(page, t, at(i), cy, fs, { ...o, right: true, ...(under && underColor === C.gold ? { color: C.gold, face: "semi" as const } : {}) });
    };
    heads.forEach((h, i) => h.forEach((l, k) =>
      pen.text(page, l, at(i), 204 + headH - 15 - (h.length - 1 - k) * hs * 1.15, hs, { face: "bold", track: 0.5, right: i > 0 })));
    rows.forEach((r, k) => {
      const y = top + k * rh, cy = y + rh / 2;
      rule(page, y);
      pen.text(page, r.name, L, cy, fs, { face: "semi", max: widths[0] - 8 });
      r.cells.forEach((c, i) => put(i + 1, c.amount === null ? "–" : formatRupees(c.amount), cy, c.amount === null ? { color: C.muted } : {}, c.mark ?? ""));
      put(shareAt, formatRupees(r.share), cy, { face: "bold" });
      put(shareAt + 1, r.upfront ? formatRupees(r.upfront) : "–", cy, r.upfront ? {} : { color: C.muted });
      put(shareAt + 2, gets(r), cy, { face: "semi", color: r.net < 0 ? C.pitch : r.net === 0 ? C.muted : C.ink }, backNote(r), C.muted, "medium");
    });
    const end = top + rows.length * rh;
    if (!last) { rule(page, end); return end; }
    rule(page, end, C.ink, 1.5);
    rule(page, end + rh, C.ink, 1.5);
    pen.text(page, "Total", L, end + rh / 2, fs, { face: "bold" });
    const sum = s.columns.reduce((t, c) => t + c.amount, 0);
    s.columns.forEach((c, i) => put(i + 1, formatRupees(c.amount), end + rh / 2, { face: "bold" }));
    put(shareAt, formatRupees(sum), end + rh / 2, { face: "bold" });
    put(shareAt + 1, formatRupees(sum), end + rh / 2, { face: "bold" });
    return end + rh;
  }
}
