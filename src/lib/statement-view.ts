import { formatRupees } from "./money/split";

/**
 * What the match PDF says about each player and how the money moved (owner, 12 Dec 2026), kept
 * apart from the drawing so the unit test checks every case:
 *  - the collector: "Own share" (he never pays himself);
 *  - waived (nothing to pay): "Waived", dated when the match was finalized;
 *  - paid more upfront than his share: "Paid back" once the team repaid him (with when and how),
 *    "Team owes ₹30" until then; a line under the table explains it;
 *  - everyone else: "Paid" with when and how ("11 Dec | Google Pay"), or "₹236 due".
 */

export interface StatementPlayer {
  name: string; waived: boolean; waive_reason: string | null; share_paise: number; paid_paise: number;
  left_paise: number; collector: boolean; paid_on: string[];
  notes?: string[];
  upfront_paise?: number;
  /** What the team owed him for this match (upfront − share), and what it still owes. */
  owed_paise?: number;
  owed_left_paise?: number;
  paid_how?: { date: string; method: string; app: string | null }[];
  paid_back?: { date: string; method: string; amount_paise: number }[];
}

export type Tone = "paid" | "due" | "back" | "owes" | "waived" | "own";

const APP: Record<string, string> = { gpay: "Google Pay", phonepe: "PhonePe", paytm: "Paytm", cred: "CRED", bhim: "BHIM" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-11" or an ISO time → "11 Dec" (India time for times). */
export function shortDate(s: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00+05:30`) : new Date(s);
  const ist = new Date(d.getTime() + 330 * 60_000);
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}`;
}

/** "11 Dec | Google Pay, 12 Dec | Cash" (one per day and way). */
function whenHow(items: { date: string; method: string; app?: string | null }[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of items) {
    const how = i.method === "UPI" ? (i.app && APP[i.app]) || "UPI" : "Cash";
    const t = `${shortDate(i.date)} | ${how}`;
    if (!seen.has(t)) { seen.add(t); out.push(t); }
  }
  return out.join(", ");
}

export const isWaived = (p: StatementPlayer) => p.share_paise === 0 && (p.waived || (p.notes ?? []).some((n) => n.startsWith("Waived")));

/** The Left column's tag and the Paid on column for one player. */
export function playerStatus(p: StatementPlayer, finalizedAt: string | null): { tag: string; tone: Tone; paidOn: string } {
  if (p.collector) return { tag: "Own share", tone: "own", paidOn: "" };
  if (isWaived(p)) return { tag: "Waived", tone: "waived", paidOn: finalizedAt ? shortDate(finalizedAt) : "" };
  const owed = p.owed_paise ?? 0;
  if (owed > 0) {
    const left = p.owed_left_paise ?? 0;
    const back = p.paid_back ?? [];
    if (left > 0) {
      return { tag: `Team owes ${formatRupees(left)}`, tone: "owes", paidOn: back.length ? `${formatRupees(owed - left)} back ${whenHow(back)}` : "" };
    }
    return { tag: "Paid back", tone: "back", paidOn: back.length ? whenHow(back) : "Against his other dues" };
  }
  if (p.left_paise > 0) return { tag: `${formatRupees(p.left_paise)} due`, tone: "due", paidOn: whenHow(p.paid_how ?? []) };
  const how = whenHow(p.paid_how ?? []);
  return { tag: "Paid", tone: "paid", paidOn: how || ((p.upfront_paise ?? 0) > 0 ? "From his upfront" : p.paid_paise > 0 ? "Credit" : "") };
}

/** Lines under the Players table for each player the team owed for this match. */
export function payBackNotes(players: StatementPlayer[]) {
  const collector = players.find((p) => p.collector)?.name.split(" ")[0] ?? "The collector";
  return players.filter((p) => !p.collector && (p.owed_paise ?? 0) > 0).map((p) => {
    const first = p.name.split(" ")[0];
    const owed = p.owed_paise ?? 0;
    const left = p.owed_left_paise ?? 0;
    const start = `${first} paid ${formatRupees(p.upfront_paise ?? 0)} upfront and his share is ${formatRupees(p.share_paise)}, so the team owed him ${formatRupees(owed)}.`;
    const back = (p.paid_back ?? []).map((b) => `${formatRupees(b.amount_paise)} ${b.method === "UPI" ? "by UPI" : "in cash"} on ${shortDate(b.date)}`);
    if (left === 0) return `${start} ${back.length ? `Paid back: ${back.join(", ")}.` : "Settled against what he owed for other matches."}`;
    return `${start} ${back.length ? `Paid back so far: ${back.join(", ")}. ` : ""}Still to pay back: ${formatRupees(left)} (${collector} pays him once the others have paid).`;
  });
}

/** "How the money moved": who paid upfront, what was collected and paid back, and what's still owed. */
export function moneyMoved(players: StatementPlayer[], costs: { amount_paise: number; paid_by: string; category: string }[],
  label: (category: string) => string) {
  const lines: string[] = [];
  const byPayer = new Map<string, { amount: number; what: string[] }>();
  for (const c of costs) {
    const e = byPayer.get(c.paid_by) ?? { amount: 0, what: [] };
    e.amount += c.amount_paise;
    if (!e.what.includes(label(c.category))) e.what.push(label(c.category));
    byPayer.set(c.paid_by, e);
  }
  for (const [who, e] of byPayer) lines.push(`${who} paid ${formatRupees(e.amount)} upfront (${e.what.join(", ")}).`);
  const others = players.filter((p) => !p.collector);
  const collected = others.reduce((s, p) => s + Math.max(0, p.paid_paise - Math.min(p.share_paise, p.upfront_paise ?? 0)), 0);
  const payers = others.filter((p) => p.paid_paise - Math.min(p.share_paise, p.upfront_paise ?? 0) > 0).length;
  if (collected > 0) lines.push(`${formatRupees(collected)} collected from ${payers} player${payers === 1 ? "" : "s"} for their shares.`);
  const back = others.reduce((s, p) => s + (p.paid_back ?? []).reduce((t, b) => t + b.amount_paise, 0), 0);
  if (back > 0) lines.push(`${formatRupees(back)} paid back to players who paid upfront.`);
  const toBack = others.reduce((s, p) => s + (p.owed_left_paise ?? 0), 0);
  if (toBack > 0) lines.push(`${formatRupees(toBack)} still to be paid back.`);
  const due = others.filter((p) => p.left_paise > 0);
  lines.push(due.length
    ? `${formatRupees(due.reduce((s, p) => s + p.left_paise, 0))} still to collect from ${due.length} player${due.length === 1 ? "" : "s"}.`
    : "Nobody owes anything more for this match.");
  return lines;
}

/** The tags in the Left column and what each means (a small table at the end of the PDF, owner 12 Dec 2026). */
export const TAG_KEY: { tag: string; tone: Tone; meaning: string }[] = [
  { tag: "Paid", tone: "paid", meaning: "Paid his share in full" },
  { tag: "₹ due", tone: "due", meaning: "Still has this much to pay" },
  { tag: "Waived", tone: "waived", meaning: "Nothing to pay for this match" },
  { tag: "Own share", tone: "own", meaning: "Collector's share, already with him" },
  { tag: "Team owes", tone: "owes", meaning: "Paid extra; not repaid yet" },
  { tag: "Paid back", tone: "back", meaning: "Team repaid what he paid extra" },
];
