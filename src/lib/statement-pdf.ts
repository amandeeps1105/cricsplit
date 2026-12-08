import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { formatRupees } from "./money/split";

/**
 * The match PDF ("statement"). Built on the server from what the database
 * returns for the admin (admin_match_statement): names and amounts only, never
 * numbers, UPI IDs or UTRs. Pure: give it the data and the font files.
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
  costs: { category: string; description: string | null; amount_paise: number; paid_by: string }[];
  players: {
    name: string; waived: boolean; waive_reason: string | null; share_paise: number; paid_paise: number;
    left_paise: number; collector: boolean; paid_on: string[];
    /** Waiver lines, as on the match screen (public.waiver_notes): "Waived: Birthday", "Waived (Ground): Injured"… */
    notes?: string[];
  }[];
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
const C = {
  ink: rgb(0x0f / 255, 0x1d / 255, 0x16 / 255),
  muted: rgb(0x5a / 255, 0x6a / 255, 0x61 / 255),
  line: rgb(0xdc / 255, 0xe4 / 255, 0xde / 255),
  outfield: rgb(0x0f / 255, 0x5b / 255, 0x3a / 255),
  turf: rgb(0xe7 / 255, 0xf1 / 255, 0xea / 255),
  pitch: rgb(0x0f / 255, 0x6b / 255, 0x40 / 255),
  owe: rgb(0xc8 / 255, 0x2e / 255, 0x23 / 255),
  gold: rgb(0x6b / 255, 0x4a / 255, 0x0d / 255),
  white: rgb(1, 1, 1),
};

const A4 = { w: 595.28, h: 841.89 };
const M = 40;            // page margin
const FOOTER = 118;      // space kept for the check box at the bottom

const IST = "Asia/Kolkata";
const day = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(new Date(iso.length === 10 ? iso + "T12:00:00+05:30" : iso));
const longDay = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(new Date(iso + "T12:00:00+05:30"));
const dayTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: IST }).format(new Date(iso));
const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: IST }).format(new Date(iso + "T12:00:00+05:30"));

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
  draw(page: PDFPage, text: string, x: number, y: number, size: number, opts: { face?: Face; color?: ReturnType<typeof rgb>; align?: "left" | "right"; max?: number } = {}) {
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

  const pages: PDFPage[] = [];
  let page = pdf.addPage([A4.w, A4.h]);
  pages.push(page);
  let y = header(page, w, d);

  /** The table being drawn, so its headings repeat on the next page. */
  let heading: Cols | null = null;
  const newPage = () => {
    page = pdf.addPage([A4.w, A4.h]);
    pages.push(page);
    y = A4.h - M;
    w.draw(page, `${d.ref}. ${d.team_name} ${matchTitle(d)} (continued)`, M, y - 10, 9, { color: C.muted, max: A4.w - 2 * M });
    y -= 34;
    if (heading) {
      tableHead(page, w, y, heading);
      y -= 16;
    }
  };
  const room = (h: number) => { if (y - h < FOOTER + M) newPage(); };

  // Money at a glance.
  const boxW = (A4.w - 2 * M - 16) / 3;
  [["Total cost", formatRupees(d.total_paise), C.ink], ["Collected", formatRupees(d.collected_paise), C.pitch],
   ["Still owed", formatRupees(d.left_paise), d.left_paise > 0 ? C.owe : C.ink]].forEach(([label, value, color], i) => {
    const x = M + i * (boxW + 8);
    page.drawRectangle({ x, y: y - 50, width: boxW, height: 50, color: C.turf });
    w.draw(page, label as string, x + 12, y - 18, 9, { color: C.muted, face: "bold" });
    w.draw(page, value as string, x + 12, y - 39, 16, { face: "extraBold", color: color as ReturnType<typeof rgb> });
  });
  y -= 76;

  // Costs.
  w.draw(page, "Costs", M, y, 13, { face: "extraBold" });
  y -= 18;
  const cx = { cost: M, by: M + 250, amt: A4.w - M };
  heading = [["Cost", cx.cost], ["Paid by", cx.by], ["Amount", cx.amt, "right"]];
  tableHead(page, w, y, heading);
  y -= 16;
  for (const c of d.costs) {
    room(20);
    const label = CATEGORY[c.category] ?? c.category;
    w.draw(page, c.description ? `${label}: ${c.description}` : label, cx.cost, y, 10, { max: 240 });
    w.draw(page, c.paid_by, cx.by, y, 10, { max: 160, color: C.muted });
    w.draw(page, formatRupees(c.amount_paise), cx.amt, y, 10, { align: "right", face: "bold" });
    y -= 6;
    rule(page, y);
    y -= 14;
  }
  room(20);
  w.draw(page, "Total", cx.cost, y, 10, { face: "bold" });
  w.draw(page, formatRupees(d.total_paise), cx.amt, y, 10, { align: "right", face: "extraBold" });
  y -= 30;
  heading = null;

  // Players.
  room(60);
  w.draw(page, "Players", M, y, 13, { face: "extraBold" });
  y -= 18;
  const px = { name: M, share: M + 238, paid: M + 306, left: M + 374, on: M + 392 };
  heading = [["Player", px.name], ["Share", px.share, "right"], ["Paid", px.paid, "right"], ["Left", px.left, "right"], ["Paid on", px.on]];
  tableHead(page, w, y, heading);
  y -= 16;
  for (const p of d.players) {
    const notes = [
      ...(p.notes ?? (p.waived ? [`Waived${p.waive_reason ? `: ${p.waive_reason}` : ""}`] : [])),
      ...(p.collector ? ["Collects the team's money"] : []),
    ];
    room(22 + notes.length * 12);
    w.draw(page, p.name, px.name, y, 10, { face: "bold", max: 170 });
    if (p.waived && p.share_paise === 0) {
      w.draw(page, "Nothing to pay", px.left, y, 10, { align: "right", color: C.muted });
    } else {
      w.draw(page, formatRupees(p.share_paise), px.share, y, 10, { align: "right" });
      w.draw(page, formatRupees(p.paid_paise), px.paid, y, 10, { align: "right", color: C.pitch });
      w.draw(page, p.left_paise > 0 ? formatRupees(p.left_paise) : "Paid", px.left, y, 10,
        { align: "right", face: "bold", color: p.left_paise > 0 ? C.owe : C.pitch });
      const on = p.collector ? "" : p.paid_on.map(shortDay).join(", ");
      w.draw(page, on || (p.paid_paise > 0 && !p.collector ? "Credit" : ""), px.on, y, 9, { color: C.muted, max: A4.w - M - px.on });
    }
    for (const note of notes) {
      y -= 12;
      w.draw(page, note, px.name, y, 8.5, { color: /^(Waived|Reduced)/.test(note) ? C.gold : C.muted, max: 360 });
    }
    y -= 6;
    rule(page, y);
    y -= 14;
  }

  // Every page: the check box and page numbers.
  pages.forEach((pg, i) => footer(pg, w, qr, d, checkUrl, i + 1, pages.length));
  return pdf.save();
}

function matchTitle(d: StatementData) {
  return d.opponent ? `vs ${d.opponent}` : "Match";
}

function header(page: PDFPage, w: Writer, d: StatementData) {
  const top = A4.h;
  page.drawRectangle({ x: 0, y: top - 96, width: A4.w, height: 96, color: C.outfield });
  w.draw(page, "CricSplit", M, top - 44, 22, { face: "extraBold", color: C.white });
  w.draw(page, "Match statement", M, top - 66, 11, { color: C.white });
  w.draw(page, d.ref, A4.w - M, top - 44, 14, { face: "extraBold", color: C.white, align: "right" });
  w.draw(page, `Made on ${dayTime(d.issued_at)}`, A4.w - M, top - 66, 9.5, { color: C.white, align: "right" });

  let y = top - 96 - 40;
  w.draw(page, `${d.team_name} ${matchTitle(d)}`, M, y, 20, { face: "extraBold", max: A4.w - 2 * M });
  y -= 20;
  const ids = [d.match_short_id && `Match ID ${d.match_short_id}`, d.team_short_id && `Team ID ${d.team_short_id}`].filter(Boolean).join(", ");
  const bits = [longDay(d.match_date), d.venue, d.finalized_at ? `Finalized on ${day(d.finalized_at)}` : null, ids || null].filter(Boolean);
  w.draw(page, bits.join(". ") + ".", M, y, 10, { color: C.muted, max: A4.w - 2 * M });
  return y - 26;
}

type Cols = [string, number, ("right" | "left")?][];

function tableHead(page: PDFPage, w: Writer, y: number, cols: Cols) {
  for (const [label, x, align] of cols) w.draw(page, label, x, y, 8.5, { face: "bold", color: C.muted, align: align ?? "left" });
  rule(page, y - 6);
}

function rule(page: PDFPage, y: number) {
  page.drawLine({ start: { x: M, y }, end: { x: A4.w - M, y }, thickness: 0.6, color: C.line });
}

function footer(page: PDFPage, w: Writer, qr: PDFImage, d: StatementData, checkUrl: string, n: number, of: number) {
  const size = 72;
  const top = M + FOOTER - 20;
  page.drawRectangle({ x: M, y: M + 18, width: A4.w - 2 * M, height: top - M - 18, borderColor: C.line, borderWidth: 0.8, color: C.white });
  page.drawImage(qr, { x: M + 12, y: M + 18 + (top - M - 18 - size) / 2, width: size, height: size });
  const tx = M + 12 + size + 16;
  const maxW = A4.w - M - 12 - tx;
  let y = top - 24;
  w.draw(page, "Check this statement", tx, y, 11, { face: "extraBold" });
  y -= 15;
  w.draw(page, `Scan the code or open ${checkUrl.replace(/^https:\/\//, "")}`, tx, y, 9, { color: C.pitch, max: maxW });
  y -= 13;
  w.draw(page, "It shows whether this statement is genuine and whether the match's costs have changed since.", tx, y, 8.5, { color: C.muted, max: maxW });
  y -= 12;
  w.draw(page, `Payments are as on ${dayTime(d.issued_at)}. Amounts are in Indian rupees.`, tx, y, 8.5, { color: C.muted, max: maxW });
  w.draw(page, `${d.ref}`, M, M, 8, { color: C.muted });
  w.draw(page, `Page ${n} of ${of}`, A4.w - M, M, 8, { color: C.muted, align: "right" });
}
