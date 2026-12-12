import { PDFDocument, rgb, type Color, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { formatRupees } from "./money/split";
import { STATEMENT_LOGO_PNG_BASE64 } from "./statement-logo";
import { moneyMoved, payBackNotes, playerStatus, TAG_KEY, type StatementPlayer, type Tone } from "./statement-view";

/**
 * The match PDF ("statement"). Built on the server from what the database
 * returns for the admin (admin_match_statement): names and amounts only, never
 * numbers, UPI IDs or UTRs. Pure: give it the data and the font files.
 *
 * Look (owner, 11 Dec 2026): the CricSplit logo in a green header, the match details stacked one
 * below another, money at a glance with a progress bar, and tables with soft row shading and
 * small coloured tags (Paid / due / Nothing to pay). Simple, and still prints well in black and white.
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
  /** When the match was first finalized: a waiver's date (12 Dec 2026). */
  first_finalized_at?: string | null;
  costs: { category: string; description: string | null; amount_paise: number; paid_by: string }[];
  /** Each player (see StatementPlayer in statement-view.ts for upfront, pay-backs and how each payment was made). */
  players: StatementPlayer[];
  total_paise: number;
  collected_paise: number;
  left_paise: number;
}

/** Plus Jakarta Sans (the app's font). The "ext" files carry the ₹ sign. */
export interface StatementFonts {
  regular: Uint8Array; bold: Uint8Array; extraBold: Uint8Array; regularExt: Uint8Array; boldExt: Uint8Array;
}

const CATEGORY: Record<string, string> = {
  ground: "Ground Fee", balls: "Balls", umpire: "Umpire", food: "Food", drinks: "Drinks", travel: "Travel", equipment: "Kit", other: "Other",
};

// The app's colours.
const hex = (h: number) => rgb(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
const C = {
  ink: hex(0x0f1d16),
  muted: hex(0x5a6a61),
  line: hex(0xdce4de),
  outfield: hex(0x0f5b3a),
  deep: hex(0x0b4a2f),
  turf: hex(0xe7f1ea),
  zebra: hex(0xf5f9f6),
  pitch: hex(0x0f6b40),
  owe: hex(0xc82e23),
  oweBg: hex(0xfbe9e7),
  gold: hex(0x6b4a0d),
  goldBg: hex(0xfaf1dc),
  mint: hex(0xbfe3cc),
  white: rgb(1, 1, 1),
  back: hex(0x1f4f9a),
  backBg: hex(0xe3edfb),
};
const A4 = { w: 595.28, h: 841.89 };
const M = 40;            // page margin
const G = 16;            // the one gap between blocks on the page (owner, 12 Dec 2026)
const FOOTER = 116;      // space kept for the check box at the bottom

const IST = "Asia/Kolkata";
const day = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(new Date(iso.length === 10 ? iso + "T12:00:00+05:30" : iso));
const longDay = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(new Date(iso + "T12:00:00+05:30"));
const dayTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: IST }).format(new Date(iso));

type Face = "regular" | "bold" | "extraBold";

/** Text that switches to the "ext" font for characters (like ₹) the main font lacks. */
class Writer {
  private main: Record<Face, PDFFont>;
  private ext: Record<Face, PDFFont>;
  private has: Set<number>;
  private hasExt: Set<number>;
  constructor(main: Record<Face, PDFFont>, ext: Record<Face, PDFFont>) {
    this.main = main;
    this.ext = ext;
    this.has = new Set(main.regular.getCharacterSet());
    this.hasExt = new Set(ext.regular.getCharacterSet());
  }
  /** Splits text into runs of one font each; unknown characters become "?". */
  private runs(text: string, face: Face) {
    const out: { font: PDFFont; text: string }[] = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      const [font, c] = this.has.has(cp) ? [this.main[face], ch] : this.hasExt.has(cp) ? [this.ext[face], ch] : [this.main[face], "?"];
      const last = out[out.length - 1];
      if (last && last.font === font) last.text += c;
      else out.push({ font, text: c });
    }
    return out;
  }
  width(text: string, size: number, face: Face = "regular") {
    return this.runs(text, face).reduce((w, r) => w + r.font.widthOfTextAtSize(r.text, size), 0);
  }
  /** Shortens text with "…" to fit the width. */
  fit(text: string, size: number, max: number, face: Face = "regular") {
    if (this.width(text, size, face) <= max) return text;
    let t = text;
    while (t.length > 1 && this.width(t + "…", size, face) > max) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  }
  /** Splits text into lines that fit the width. */
  lines(text: string, size: number, max: number, face: Face = "regular") {
    const out: string[] = [];
    let cur = "";
    for (const word of text.split(" ")) {
      const t = cur ? `${cur} ${word}` : word;
      if (cur && this.width(t, size, face) > max) { out.push(cur); cur = word; } else cur = t;
    }
    if (cur) out.push(cur);
    return out;
  }
  draw(page: PDFPage, text: string, x: number, y: number, size: number, opts: { face?: Face; color?: Color; align?: "left" | "right"; max?: number } = {}) {
    const face = opts.face ?? "regular";
    const t = opts.max ? this.fit(text, size, opts.max, face) : text;
    let cx = opts.align === "right" ? x - this.width(t, size, face) : x;
    for (const r of this.runs(t, face)) {
      page.drawText(r.text, { x: cx, y, size, font: r.font, color: opts.color ?? C.ink });
      cx += r.font.widthOfTextAtSize(r.text, size);
    }
  }
}

export async function buildStatementPdf(d: StatementData, checkUrl: string, fonts: StatementFonts): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`CricSplit statement ${d.ref}`);
  pdf.setSubject(`${d.team_name}: ${matchTitle(d)}`);
  pdf.setProducer("CricSplit");
  pdf.setCreator("CricSplit");
  const [regular, bold, extraBold, regularExt, boldExt] = await Promise.all([
    pdf.embedFont(fonts.regular, { subset: true }), pdf.embedFont(fonts.bold, { subset: true }), pdf.embedFont(fonts.extraBold, { subset: true }),
    pdf.embedFont(fonts.regularExt, { subset: true }), pdf.embedFont(fonts.boldExt, { subset: true }),
  ]);
  const w = new Writer({ regular, bold, extraBold }, { regular: regularExt, bold: boldExt, extraBold: boldExt });
  const qr = await pdf.embedPng(await QRCode.toBuffer(checkUrl, { errorCorrectionLevel: "M", margin: 0, width: 300, color: { dark: "#0f1d16", light: "#ffffff" } }));
  const logo = await pdf.embedPng(Uint8Array.from(atob(STATEMENT_LOGO_PNG_BASE64), (c) => c.charCodeAt(0)));

  const pages: PDFPage[] = [];
  let page = pdf.addPage([A4.w, A4.h]);
  pages.push(page);
  let y = header(page, w, logo, d);

  /** The table being drawn, so its headings repeat on the next page. */
  let heading: Cols | null = null;
  let row = 0;
  const newPage = () => {
    page = pdf.addPage([A4.w, A4.h]);
    pages.push(page);
    page.drawRectangle({ x: 0, y: A4.h - 6, width: A4.w, height: 6, color: C.outfield });
    y = A4.h - M;
    w.draw(page, `${d.ref}. ${d.team_name} ${matchTitle(d)} (continued)`, M, y - 10, 9, { color: C.muted, max: A4.w - 2 * M });
    y -= 34;
    if (heading) {
      tableHead(page, w, y, heading);
      y -= 22;
    }
  };
  // Rows may come down to just above the check box (its top is at M + FOOTER - 18).
  const room = (h: number) => { if (y - h < FOOTER + M - 22) newPage(); };
  /** Soft shading behind every other row. */
  const shade = (h: number) => {
    if (row++ % 2 === 1) page.drawRectangle({ x: M, y: y - h + 13, width: A4.w - 2 * M, height: h, color: C.zebra });
  };

  // The match details, stacked one below another (left), and money at a glance (right).
  const details: [string, string][] = [
    ["Date", longDay(d.match_date)],
    ...(d.venue ? [["Ground", d.venue] as [string, string]] : []),
    ...(d.finalized_at ? [["Finalized", day(d.finalized_at)] as [string, string]] : []),
    ...(d.match_short_id ? [["Match ID", d.match_short_id] as [string, string]] : []),
    ...(d.team_short_id ? [["Team ID", d.team_short_id] as [string, string]] : []),
  ];
  const gap = 12;
  const leftW = 300;
  const rightW = A4.w - 2 * M - leftW - gap;
  const rowH = 17;
  const cardH = Math.max(36 + details.length * rowH, 124);
  // Details card.
  roundRect(page, M, y, leftW, cardH, 10, { color: C.white, border: C.line });
  w.draw(page, "MATCH DETAILS", M + 16, y - 20, 7.5, { face: "bold", color: C.pitch });
  details.forEach(([label, value], i) => {
    const ry = y - 40 - i * rowH;
    w.draw(page, label, M + 16, ry, 9, { color: C.muted });
    w.draw(page, value, M + 92, ry, 9.5, { face: "bold", max: leftW - 92 - 14 });
    if (i < details.length - 1) {
      page.drawLine({ start: { x: M + 16, y: ry - 6.5 }, end: { x: M + leftW - 16, y: ry - 6.5 }, thickness: 0.4, color: C.line });
    }
  });
  // Money card.
  const mx = M + leftW + gap;
  roundRect(page, mx, y, rightW, cardH, 10, { color: C.turf });
  w.draw(page, "MONEY AT A GLANCE", mx + 16, y - 20, 7.5, { face: "bold", color: C.pitch });
  w.draw(page, "Total cost", mx + 16, y - 42, 9, { color: C.muted });
  w.draw(page, formatRupees(d.total_paise), mx + rightW - 16, y - 44, 15, { face: "extraBold", align: "right" });
  const share = d.total_paise > 0 ? Math.max(0, Math.min(1, d.collected_paise / Math.max(1, d.collected_paise + d.left_paise))) : 1;
  const barY = y - 62;
  const barW = rightW - 32;
  roundRect(page, mx + 16, barY, barW, 7, 3.5, { color: C.mint });
  if (share > 0) roundRect(page, mx + 16, barY, Math.max(7, barW * share), 7, 3.5, { color: C.pitch });
  w.draw(page, "Shares paid", mx + 16, y - 82, 9, { color: C.muted });
  w.draw(page, formatRupees(d.collected_paise), mx + rightW - 16, y - 82, 10.5, { face: "extraBold", color: C.pitch, align: "right" });
  w.draw(page, "Still owed", mx + 16, y - 99, 9, { color: C.muted });
  w.draw(page, d.left_paise > 0 ? formatRupees(d.left_paise) : "Nothing", mx + rightW - 16, y - 99, 10.5,
    { face: "extraBold", color: d.left_paise > 0 ? C.owe : C.pitch, align: "right" });
  // When the payments were counted, next to the money (12 Dec 2026).
  w.draw(page, `Payments as on ${dayTime(d.issued_at)}`, mx + 16, y - cardH + 12, 7.5, { color: C.muted, max: rightW - 32 });
  y -= cardH + G + 12; // the next title's bar starts 12pt above its baseline


  // Costs.
  sectionTitle(page, w, "Costs", M, y);
  y -= 22;
  const cx = { cost: M + 10, by: M + 262, amt: A4.w - M - 10 };
  heading = [["Cost", cx.cost], ["Paid by", cx.by], ["Amount", cx.amt, "right"]];
  tableHead(page, w, y, heading);
  y -= 22;
  row = 0;
  for (const c of d.costs) {
    room(18);
    shade(18);
    const label = CATEGORY[c.category] ?? c.category;
    w.draw(page, c.description ? `${label}: ${c.description}` : label, cx.cost, y, 10, { max: 240 });
    w.draw(page, c.paid_by, cx.by, y, 10, { max: 150, color: C.muted });
    w.draw(page, formatRupees(c.amount_paise), cx.amt, y, 10, { align: "right", face: "bold" });
    y -= 18;
  }
  room(24);
  page.drawLine({ start: { x: M, y: y + 12 }, end: { x: A4.w - M, y: y + 12 }, thickness: 1, color: C.ink });
  w.draw(page, "Total", cx.cost, y - 2, 10, { face: "extraBold" });
  w.draw(page, formatRupees(d.total_paise), cx.amt, y - 2, 11, { align: "right", face: "extraBold" });
  y -= 5 + G + 12;
  heading = null;

  // Players.
  room(70);
  sectionTitle(page, w, "Players", M, y);
  y -= 22;
  const px = { name: M + 10, share: M + 222, paid: M + 280, left: M + 362, on: M + 376 };
  heading = [["Player", px.name], ["Share", px.share, "right"], ["Paid", px.paid, "right"], ["Left", px.left, "right"], ["Paid on", px.on]];
  tableHead(page, w, y, heading);
  y -= 22;
  row = 0;
  const fin = d.first_finalized_at ?? d.finalized_at;
  const TONES: Record<Tone, [Color, Color]> = {
    paid: [C.turf, C.pitch], due: [C.oweBg, C.owe], back: [C.backBg, C.back], owes: [C.goldBg, C.gold],
    waived: [C.goldBg, C.gold], own: [C.line, C.muted],
  };
  for (const p of d.players) {
    const notes = [
      ...(p.notes ?? (p.waived ? [`Waived${p.waive_reason ? `: ${p.waive_reason}` : ""}`] : [])),
      ...(p.collector ? ["Collects the team's money"] : []),
      ...((p.upfront_paise ?? 0) > 0 && !p.collector ? [`Paid ${formatRupees(p.upfront_paise ?? 0)} upfront`] : []),
    ];
    const h = 18 + notes.length * 11;
    room(h);
    shade(h);
    const st = playerStatus(p, fin);
    w.draw(page, p.name, px.name, y, 10, { face: "bold", max: 150 });
    w.draw(page, formatRupees(p.share_paise), px.share, y, 10, { align: "right" });
    w.draw(page, p.collector ? "—" : formatRupees(p.paid_paise), px.paid, y, 10, { align: "right", color: p.collector || p.paid_paise === 0 ? C.muted : C.pitch });
    tag(page, w, st.tag, px.left, y, TONES[st.tone][0], TONES[st.tone][1]);
    w.draw(page, st.paidOn, px.on, y, 8.5, { color: C.muted, max: A4.w - M - 8 - px.on });
    for (const note of notes) {
      y -= 11;
      w.draw(page, note, px.name, y, 8, { color: /^(Waived|Reduced)/.test(note) ? C.gold : C.muted, max: 360 });
    }
    y -= 18;
  }
  heading = null;

  // Under the table: each pay-back explained.
  const after = payBackNotes(d.players).map((t) => ({ t, size: 9, color: C.ink }));
  y += 13; // the bottom edge of the last row
  if (after.length) y -= 13;
  for (const a of after) {
    const ls = w.lines(a.t, a.size, A4.w - 2 * M - 20);
    room(ls.length * (a.size + 4) + 6);
    for (const l of ls) {
      w.draw(page, l, M + 10, y, a.size, { color: a.color });
      y -= a.size + 4;
    }
  }
  if (after.length) y += 9; // back up to the last line's bottom

  // Two cards under the tables, one gap (G) apart (12 Dec 2026). `top` is where the next card starts.
  const boxW = A4.w - 2 * M;
  const GAP = G;
  let top = y - G;
  const card = (h: number) => {
    if (top - h < FOOTER + M - 18 + G) { newPage(); top = y; }
    const t = top;
    top -= h + GAP;
    return t;
  };

  // How the money moved: who paid upfront, what was collected and paid back, what's left.
  const moved = moneyMoved(d.players, d.costs, (c) => CATEGORY[c] ?? c);
  const movedLines = moved.flatMap((l) => w.lines(l, 8.5, boxW - 32));
  const boxH = 34 + movedLines.length * 12;
  let t = card(boxH);
  roundRect(page, M, t, boxW, boxH, 10, { color: C.zebra, border: C.line });
  w.draw(page, "HOW THE MONEY MOVED", M + 16, t - 18, 7.5, { face: "bold", color: C.pitch });
  movedLines.forEach((l, k) => w.draw(page, l, M + 16, t - 34 - k * 12, 8.5));

  // Important terms (owner, 12 Dec 2026): a 3 x 2 grid; each term is its tag with the meaning under it.
  const cols = 3;
  const cellW = (boxW - 32) / cols;
  const cellH = 30;
  const keyH = 32 + Math.ceil(TAG_KEY.length / cols) * cellH;
  t = card(keyH);
  roundRect(page, M, t, boxW, keyH, 10, { color: C.white, border: C.line });
  w.draw(page, "IMPORTANT TERMS", M + 16, t - 18, 7.5, { face: "bold", color: C.pitch });
  TAG_KEY.forEach((k, i) => {
    const cx0 = M + 16 + (i % cols) * cellW;
    const cy = t - 38 - Math.floor(i / cols) * cellH;
    tag(page, w, k.tag, cx0 + w.width(k.tag, 8.5, "bold") + 14, cy, TONES[k.tone][0], TONES[k.tone][1]);
    w.draw(page, k.meaning, cx0 + 1, cy - 13, 8, { color: C.muted, max: cellW - 12 });
  });
  y = top;

  // Every page: the check box and page numbers.
  pages.forEach((pg, i) => footer(pg, w, qr, d, checkUrl, i + 1, pages.length));
  return pdf.save();
}

function matchTitle(d: StatementData) {
  return d.opponent ? `vs ${d.opponent}` : "Match";
}

/** A rectangle with round corners; (x, top) is its top-left corner. */
function roundRect(page: PDFPage, x: number, top: number, width: number, height: number, r: number,
  o: { color?: Color; border?: Color }) {
  const rr = Math.min(r, width / 2, height / 2);
  const path = `M ${rr} 0 H ${width - rr} A ${rr} ${rr} 0 0 1 ${width} ${rr} V ${height - rr} A ${rr} ${rr} 0 0 1 ${width - rr} ${height} `
    + `H ${rr} A ${rr} ${rr} 0 0 1 0 ${height - rr} V ${rr} A ${rr} ${rr} 0 0 1 ${rr} 0 Z`;
  page.drawSvgPath(path, { x, y: top, color: o.color, borderColor: o.border, borderWidth: o.border ? 0.8 : 0 });
}

/** A small coloured tag ending at x (right-aligned), on the text line at y. */
function tag(page: PDFPage, w: Writer, text: string, x: number, y: number, bg: Color, fg: Color) {
  const size = 8.5;
  const tw = w.width(text, size, "bold");
  roundRect(page, x - tw - 14, y + 10, tw + 14, 14.5, 7.25, { color: bg });
  w.draw(page, text, x - 7, y, size, { face: "bold", color: fg, align: "right" });
}

/** "Costs", with a short green bar in front. */
function sectionTitle(page: PDFPage, w: Writer, text: string, x: number, y: number) {
  roundRect(page, x, y + 12, 4, 14, 2, { color: C.pitch });
  w.draw(page, text, x + 12, y, 13, { face: "extraBold" });
}

function header(page: PDFPage, w: Writer, logo: PDFImage, d: StatementData) {
  const top = A4.h;
  const bandH = 94;
  page.drawRectangle({ x: 0, y: top - bandH, width: A4.w, height: bandH, color: C.outfield });
  // A quiet ball-seam motif on the right of the band.
  page.drawCircle({ x: A4.w - 40, y: top - 12, size: 76, color: C.deep, opacity: 0.4 });
  page.drawCircle({ x: A4.w - 40, y: top - 12, size: 54, borderColor: C.white, borderWidth: 0.8, borderOpacity: 0.1, opacity: 0 });
  page.drawRectangle({ x: 0, y: top - bandH, width: A4.w, height: 3, color: C.mint });
  const ls = 44;
  page.drawImage(logo, { x: M, y: top - 25 - ls, width: ls, height: ls });
  w.draw(page, "CricSplit", M + ls + 12, top - 43, 22, { face: "extraBold", color: C.white });
  w.draw(page, "Match statement", M + ls + 12, top - 61, 10.5, { color: C.mint });
  w.draw(page, "STATEMENT NO.", A4.w - M, top - 27, 7.5, { face: "bold", color: C.mint, align: "right" });
  w.draw(page, d.ref, A4.w - M, top - 45, 15, { face: "extraBold", color: C.white, align: "right" });
  w.draw(page, `Made on ${dayTime(d.issued_at)}`, A4.w - M, top - 61, 9, { color: C.mint, align: "right" });

  // "Sky Hawks vs Delhi Dominators": the team in ink, the rest in green.
  const y = top - bandH - 32;
  const vs = d.opponent ? ` vs ${d.opponent}` : " · Match";
  const team = w.fit(d.team_name, 20, (A4.w - 2 * M) * 0.6, "extraBold");
  w.draw(page, team, M, y, 20, { face: "extraBold" });
  w.draw(page, vs, M + w.width(team, 20, "extraBold"), y, 20, { face: "extraBold", color: C.pitch, max: A4.w - 2 * M - w.width(team, 20, "extraBold") });
  return y - 5 - G;
}

type Cols = [string, number, ("right" | "left")?][];

function tableHead(page: PDFPage, w: Writer, y: number, cols: Cols) {
  roundRect(page, M, y + 13, A4.w - 2 * M, 20, 5, { color: C.turf });
  for (const [label, x, align] of cols) w.draw(page, label.toUpperCase(), x, y, 7.5, { face: "bold", color: C.pitch, align: align ?? "left" });
}

function footer(page: PDFPage, w: Writer, qr: PDFImage, d: StatementData, checkUrl: string, n: number, of: number) {
  // Same padding as the other cards (owner, 12 Dec 2026): 16pt at the sides, 14pt top and bottom.
  const PADX = 16;
  const PADY = 14;
  const frame = 52;            // white frame round the QR code
  const size = frame - 8;      // the code itself
  const top = M + FOOTER - 18;
  const boxH = frame + 2 * PADY;
  roundRect(page, M, top, A4.w - 2 * M, boxH, 10, { color: C.zebra, border: C.line });
  roundRect(page, M + PADX, top - PADY, frame, frame, 6, { color: C.white, border: C.line });
  page.drawImage(qr, { x: M + PADX + 4, y: top - PADY - 4 - size, width: size, height: size });
  const tx = M + PADX + frame + 16;
  const maxW = A4.w - M - PADX - tx;
  let y = top - PADY - 11;
  w.draw(page, "Check this statement", tx, y, 11, { face: "extraBold" });
  y -= 15;
  w.draw(page, `Scan the code or open ${checkUrl.replace(/^https:\/\//, "")}`, tx, y, 9, { color: C.pitch, face: "bold", max: maxW });
  y -= 13;
  w.draw(page, "It shows whether this statement is genuine and whether the match's costs have changed since.", tx, y, 8.5, { color: C.muted, max: maxW });
  y -= 12;
  w.draw(page, "Amounts are in Indian rupees.", tx, y, 8.5, { color: C.muted, max: maxW });
  w.draw(page, `CricSplit · ${d.ref}`, M, M, 8, { color: C.muted });
  w.draw(page, `Page ${n} of ${of}`, A4.w - M, M, 8, { color: C.muted, align: "right" });
}
