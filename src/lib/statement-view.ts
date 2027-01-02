import type { PayBack } from "@shared/pay-back";
import type { MatchExpense, MatchParticipant, MatchShare } from "@shared/match-view";
import { splitTable, type SplitTableCell } from "@shared/split-explain";
import { formatRupees } from "./money/split";

/**
 * What the match PDF says (owner, 2 Jan 2027: "The Scorecard", two pages), kept apart from the drawing so the unit
 * test checks every case. Page 1: each player's status with when and how he paid. Page 2: every player's split.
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

export type Tone = "paid" | "due" | "owes" | "waived" | "own";

const APP: Record<string, string> = { gpay: "Google Pay", phonepe: "PhonePe", paytm: "Paytm", cred: "CRED", bhim: "BHIM" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-11" or an ISO time → "11 Dec" (India time for times). */
export function shortDate(s: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00+05:30`) : new Date(s);
  const ist = new Date(d.getTime() + 330 * 60_000);
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}`;
}

const sum = (items: number[]) => items.reduce((t, n) => t + n, 0);
const list = (names: string[]) => names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
const isUpi = (method: string | null) => method?.toLowerCase() === "upi";

/** "11 Dec, Google Pay and 12 Dec, Cash" (one per day and way); then a shorter way to say it, for when there's no room. */
function whenHow(items: { date: string; method: string; app?: string | null }[]): string[] {
  if (items.length === 0) return [];
  const each = [...new Set(items.map((i) => `${shortDate(i.date)}, ${isUpi(i.method) ? (i.app && APP[i.app]) || "UPI" : "Cash"}`))];
  return each.length === 1 ? each : [list(each), `${each.length} payments, last on ${shortDate(items[items.length - 1].date)}`];
}

export const isWaived = (p: StatementPlayer) => p.share_paise === 0 && (p.waived || (p.notes ?? []).some((n) => n.startsWith("Waived")));

/** One player on page 1: his status, and the words beside it (the longest first: the page takes the first that fits). */
export function playerStatus(p: StatementPlayer, someoneIsOwed = false): { tag: string; tone: Tone; detail: string[] } {
  if (p.collector) return { tag: "COLLECTOR", tone: "own", detail: [someoneIsOwed ? "Collects the money and pays back" : "Collects the money"] };
  const owed = p.owed_paise ?? 0;
  if (owed > 0) {
    const left = p.owed_left_paise ?? 0;
    const back = p.paid_back ?? [];
    const got = formatRupees(sum(back.map((b) => b.amount_paise)));
    const said = back.length === 0 ? []
      : back.length === 1 ? [`${got} on ${whenHow(back)[0]}`]
      : [`${got} on ${whenHow(back)[0]}`, `${got} in ${back.length} payments, last on ${shortDate(back[back.length - 1].date)}`];
    if (left > 0) return { tag: `${formatRupees(left)} TO GET`, tone: "owes", detail: said.map((t) => t.replace(" ", " paid back ")) };
    return back.length ? { tag: "PAID BACK", tone: "paid", detail: said } : { tag: "SETTLED", tone: "paid", detail: ["Used for his other dues"] };
  }
  if (isWaived(p)) {
    const why = p.waive_reason ?? (p.notes ?? []).find((n) => n.startsWith("Waived"))?.replace(/^Waived(?: \([^)]*\))?:? ?/, "");
    return { tag: "WAIVED", tone: "waived", detail: why ? [why] : [] };
  }
  const how = whenHow(p.paid_how ?? []);
  if (p.left_paise > 0) {
    if (p.paid_paise <= 0) return { tag: "NOT PAID", tone: "due", detail: [] };
    const paid = `${formatRupees(p.paid_paise)} paid`;
    return { tag: `${formatRupees(p.left_paise)} LEFT`, tone: "due", detail: [...how.map((h) => `${paid}, ${h}`), paid] };
  }
  if (p.share_paise === 0) return { tag: "NOTHING TO PAY", tone: "own", detail: [] };
  return { tag: "PAID", tone: "paid", detail: how.length ? how : [(p.upfront_paise ?? 0) > 0 ? "From what he paid upfront" : "From his credit"] };
}

/** Who still owes first, then everyone else, each A to Z. */
export const dueFirst = (players: StatementPlayer[]) => {
  const due = (p: StatementPlayer) => Number(!p.collector && p.left_paise > 0);
  return [...players].sort((a, b) => due(b) - due(a) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
};

/** The words in the Total row. */
export function totalLine(players: StatementPlayer[]) {
  const due = players.filter((p) => !p.collector && p.left_paise > 0).length;
  if (due > 0) return `${due} still to pay`;
  const back = sum(players.filter((p) => !p.collector).map((p) => p.owed_left_paise ?? 0));
  return back > 0 ? `${formatRupees(back)} still to pay back` : "Everyone has paid";
}

/* ---- Page 2: every player's split ---- */

export interface SplitRow {
  name: string; cells: SplitTableCell[]; share: number; upfront: number; net: number;
  collector: boolean; played: boolean;
  /** Only for a player who paid more than his share, and isn't the collector. */
  back: { left_paise: number; paid: { date: string; method: string; amount_paise: number }[] } | null;
}
export interface StatementSplit {
  collector: string;
  columns: { label: string; amount: number; paidBy: string }[];
  rows: SplitRow[];
  /** "How each cost was split", costs shared the same way together. */
  how: { title: string; text: string }[];
}

/** First names, except where two in this match share one (then the full names). */
export function shortNames(names: string[]) {
  const first = (n: string) => n.trim().split(/\s+/)[0];
  const count = new Map<string, number>();
  for (const n of new Set(names)) count.set(first(n), (count.get(first(n)) ?? 0) + 1);
  return (n: string) => (n === "Former player" || (count.get(first(n)) ?? 0) > 1 ? n : first(n));
}

/** From the amounts saved for this match. Costs added after it was finalized are in it, so page 2 adds up to page 1. */
export function statementSplit(opts: {
  expenses: MatchExpense[]; shares: MatchShare[]; participants: MatchParticipant[]; payBacks: Map<string, PayBack>;
  name: (id: string) => string; collector: string | null;
}): StatementSplit {
  const { shares, participants, payBacks, name, collector } = opts;
  const costs = opts.expenses.map((e) => ({ ...e, adjustment_id: null }));
  const table = splitTable({ costs, shares, participants, name, me: null });
  const short = shortNames(table.rows.map((r) => r.name));
  const played = participants.length;
  const matchReason = new Map(participants.map((p) => [p.player_id, p.waive_reason]));

  // Costs shared the same way read as one line: "Balls and Umpire".
  const groups = new Map<string, { titles: string[]; each: string[]; text: (each: string[]) => string }>();
  costs.forEach((e, i) => {
    const its = shares.filter((s) => s.expense_id === e.id).map((s) => ({ ...s, who: name(s.player_id) })).sort((a, b) => a.who.localeCompare(b.who, "en"));
    const title = table.columns[i].label;
    if (e.split_type === "single" || its.length === 1) {
      groups.set(e.id, { titles: [title], each: [], text: () => `Only ${its.length ? short(its[0].who) : "one player"}, ${formatRupees(e.amount_paise)}.` });
      return;
    }
    const waived = its.filter((s) => s.adjustment !== "fixed" && s.amount_paise === 0);
    const reduced = its.filter((s) => s.adjustment === "fixed");
    const normal = its.filter((s) => s.adjustment !== "fixed" && s.amount_paise > 0);
    const amounts = [...new Set(normal.map((s) => s.amount_paise))].sort((a, b) => a - b);
    const each = amounts.length === 0 ? "" : amounts.length === 1 ? formatRupees(amounts[0])
      : `${formatRupees(amounts[0])} ${amounts.length === 2 ? "or" : "to"} ${formatRupees(amounts[amounts.length - 1])}`;
    const sharing = normal.length + reduced.length;
    const people = sharing === played ? `all ${played} players` : `${sharing} of ${played} players`;
    const extra: string[] = [];
    for (const s of reduced) extra.push(`${short(s.who)} pays ${formatRupees(s.amount_paise)}${s.adjustment_reason ? ` (${s.adjustment_reason})` : ""}.`);
    if (waived.length > 0) {
      extra.push(`Waived for ${list(waived.map((s) => {
        const why = s.adjustment === "waived" ? s.adjustment_reason : matchReason.get(s.player_id);
        return `${short(s.who)}${why ? ` (${why})` : ""}`;
      }))}.`);
    }
    const text = (all: string[]) => [`Shared by ${people}${all[0] ? `${all.length > 1 ? ":" : ","} ${list(all)} each` : ""}.`, ...extra].join(" ");
    const key = `${normal.map((s) => s.player_id).join()}|${extra.join()}|${amounts.length}`;
    const same = reduced.length === 0 && amounts.length === 1 ? groups.get(key) : undefined;
    if (same) { same.titles.push(title); same.each.push(each); } else groups.set(reduced.length === 0 && amounts.length === 1 ? key : e.id, { titles: [title], each: [each], text });
  });

  return {
    collector: collector ? name(collector) : "the collector",
    columns: table.columns.map((c, i) => ({ label: c.label, amount: c.amount, paidBy: short(name(costs[i].paid_by)) })),
    rows: table.rows.map((r) => {
      const b = payBacks.get(r.player_id);
      return {
        name: r.name, cells: r.cells, share: r.share, upfront: r.upfront, net: r.net, collector: r.player_id === collector,
        played: participants.some((p) => p.player_id === r.player_id),
        back: r.net < 0 && r.player_id !== collector && b
          ? { left_paise: b.left_paise, paid: b.paid_back.map((p) => ({ date: p.date, method: isUpi(p.method) ? "UPI" : "Cash", amount_paise: p.amount_paise })) } : null,
      };
    }),
    how: [...groups.values()].map((g) => ({ title: list(g.titles), text: g.text(g.each) })),
  };
}

/** The small words under "gets ₹740" on page 2. */
export function backNote(r: SplitRow): string {
  if (r.net >= 0) return "";
  if (r.collector) return "collector";
  if (!r.back) return "";
  if (r.back.left_paise > 0) return r.back.paid.length ? `${formatRupees(r.back.left_paise)} still to get` : "still to get";
  return r.back.paid.length ? `paid back ${shortDate(r.back.paid[r.back.paid.length - 1].date)}` : "settled";
}

/** "Everyone pays Amandeep, the collector. He then pays back any other player who is owed: Vikram got ₹740 on 2 Jan by UPI." */
export function whoGetsTheMoney(s: StatementSplit): string {
  const short = shortNames(s.rows.map((r) => r.name));
  const start = `Everyone pays ${s.rows.some((r) => r.collector) ? short(s.collector) : s.collector}${s.collector === "the collector" ? "" : ", the collector"}.`;
  const owed = s.rows.filter((r) => r.back);
  if (owed.length === 0) return start;
  const each = owed.map((r) => {
    const { left_paise: left, paid } = r.back!;
    const got = paid.map((p) => `${formatRupees(p.amount_paise)} on ${shortDate(p.date)} ${p.method === "UPI" ? "by UPI" : "in cash"}`);
    const still = left > 0 ? `${got.length ? "still gets" : "will get"} ${formatRupees(left)}` : "";
    return `${short(r.name)} ${[got.length ? `got ${list(got)}` : "", still].filter(Boolean).join(" and ") || "had his used for other dues"}`;
  });
  return `${start} He then pays back any other player who is owed: ${each.join("; ")}.`;
}

/** Someone who paid a cost but didn't play isn't in the database's list: he still shows on page 1 if the team owed him. */
export function withPayers(players: StatementPlayer[], split: StatementSplit): StatementPlayer[] {
  const extra = split.rows.filter((r) => r.back && !r.played && r.share === 0).map((r): StatementPlayer => ({
    name: r.name, waived: false, waive_reason: null, share_paise: 0, paid_paise: 0, left_paise: 0, collector: false, paid_on: [],
    upfront_paise: r.upfront, owed_paise: -r.net, owed_left_paise: r.back!.left_paise, paid_back: r.back!.paid,
  }));
  return [...players, ...extra];
}
