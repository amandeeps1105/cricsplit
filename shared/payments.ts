/**
 * Pay and Payments, worked out the same way on the website (src/app/teams/[id]/pay,
 * src/app/teams/[id]/payments, src/app/payments) and in the app. Pure: no database.
 */
import type { DuesRow } from "./teams";

export interface PaymentRow {
  id: string;
  team_id?: string;
  player_id: string;
  amount_paise: number;
  direction: "in" | "out";
  method: "upi" | "cash" | "write_off";
  write_off_kind?: "forgive" | "give_up" | null;
  pay_app: string | null;
  utr: string | null;
  /** The player's CricSplit reference for the team ("CS-7K2Q9A"), stored with each payment he submits. */
  pay_ref?: string | null;
  note: string | null;
  status: "claimed" | "confirmed" | "rejected";
  paid_at: string;
  rejected_reason: string | null;
  rejected_at?: string | null;
  claimed_by_player?: boolean;
  not_received?: boolean;
  /** "withdrawn": the player took it back while In Review (16 Dec 2026). */
  reject_kind?: string | null;
  /** Payment screenshot (section T): when added, how often changed, when deleted (30 days after it's settled). */
  proof_added_at?: string | null;
  proof_changes?: number;
  proof_deleted_at?: string | null;
}

/** A payment's chip on the Pay screen and in "Your payments". */
export function paymentStatus(p: Pick<PaymentRow, "status" | "not_received" | "reject_kind">) {
  if (p.status === "claimed") return { label: "In Review", tone: "gold" } as const;
  if (p.status === "confirmed") return { label: "Paid", tone: "green" } as const;
  if (p.reject_kind === "withdrawn") return { label: "Taken back", tone: "neutral" } as const;
  return { label: p.not_received ? "Not received" : "Reversed", tone: "red" } as const;
}

/**
 * Where I stand with a team on the Pay screen. The collector never pays himself: a
 * positive position is money he's holding. Anyone else pays only their own dues; team
 * money they hold (a former treasurer) is passed on, and the part the team owes them is theirs.
 */
export function payPosition(row: { balance: number; pending: number; held: number; net: number }, iCollect: boolean) {
  const balance = iCollect ? Math.min(0, row.net) : row.balance;
  const holding = iCollect ? Math.max(0, row.net) : 0;
  const heldByMe = iCollect ? 0 : row.held;
  const passOn = Math.min(heldByMe, Math.max(0, row.net));
  const teamOwesMe = Math.max(0, -(iCollect ? balance : row.net));
  const toPay = Math.max(0, balance - row.pending);
  return { balance, holding, heldByMe, passOn, teamOwesMe, toPay, pending: row.pending };
}

/** The Payments tab's dark card: what I still owe each team (never to a team I collect for). */
export function leftToPay(dues: { team_id: string; team_name: string; net_paise: number; pending_claims_paise: number }[], collects: Set<string>) {
  const rows = dues.map((d) => ({
    team_id: d.team_id, team_name: d.team_name,
    owe: collects.has(d.team_id) ? 0 : Math.max(0, Number(d.net_paise) - Number(d.pending_claims_paise)),
  }));
  const owing = rows.filter((r) => r.owe > 0);
  return { owing, owe: owing.reduce((s, r) => s + r.owe, 0) };
}

/** A team's Payments screen (captain/treasurer): who owes, who's owed, who holds team money. */
export function teamPaymentsView(dues: DuesRow[], collector: string) {
  const collectorRow = dues.find((d) => d.player_id === collector);
  const others = dues.filter((d) => d.player_id !== collector);
  const owing = others.filter((d) => d.net_paise > 0 && d.held_paise === 0).sort((a, b) => b.net_paise - a.net_paise);
  const owed = others.filter((d) => d.net_paise < 0 && d.held_paise === 0);
  // "Who paid?" for cash: players owing first, then the rest of the current squad.
  // People who left (or deleted their account) appear only while they still owe.
  const cashFrom = [
    ...owing,
    ...others.filter((d) => d.member_status === "active" && !owing.includes(d)).sort((a, b) => a.full_name.localeCompare(b.full_name)),
  ];
  // People other than the collector still holding team money (e.g. a former treasurer):
  // they pass on only what they hold beyond what the team owes them.
  const holders = others.filter((d) => d.held_paise > 0 && d.net_paise > 0).map((d) => ({ ...d, passOn: Math.min(d.held_paise, d.net_paise) }));
  return { holding: collectorRow?.net_paise ?? 0, owing, owed, cashFrom, holders };
}

/** A name for the payment forms: people who left, or deleted their account, are marked. */
export function whoLabel(d: { full_name: string; member_status: "active" | "removed" }) {
  if (d.member_status === "active") return d.full_name;
  return d.full_name === "Former player" ? "Former player (account deleted)" : `${d.full_name} (left the team)`;
}

/** "Not received" and reversals can be undone for 7 days. */
export function undoable(p: { status: string; rejected_at?: string | null; reject_kind?: string | null }, now: number) {
  // A payment the player took back can't be undone (he sends it again).
  return p.status === "rejected" && p.reject_kind !== "withdrawn" && !!p.rejected_at && now - new Date(p.rejected_at).getTime() < 7 * 24 * 3600 * 1000;
}

/**
 * Captains and treasurers can reverse an approved payment until the database's freeze time
 * (team_reverse_until): 3 weeks after the match it paid for, or 7 days after approval if later.
 * The admin always can. No freeze time known: allowed (the database still checks).
 */
export function reversible(p: { status: string; method: string }, until: string | null | undefined, now: number, admin = false) {
  if (p.status !== "confirmed" || p.method === "write_off") return false;
  if (admin || !until) return true;
  return now < new Date(until).getTime();
}

/** The note shown in place of Reverse once it's frozen. */
export const REVERSE_LOCKED_NOTE = "Reversing is frozen (3 weeks after the match). Contact the admin if something's wrong.";

const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/**
 * When a recorded payment happened. Recorded today: the real time (owner, 4 Dec 2026: a payment
 * recorded at 8 pm showed "12 pm"). An earlier day has no real time, so it gets midday India time
 * exactly, which paidWhen() shows as the date alone.
 */
export function recordedAt(date: string, now = new Date()) {
  if (date >= IST_DAY.format(now)) return now.toISOString();
  return `${date}T12:00:00+05:30`;
}

const PAID_DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const PAID_AT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * A payment's time for the screen: "4 Dec, 8:03 pm", or just "1 Dec" for a payment recorded for an
 * earlier day (stored at exactly 12:00:00 India time, which a real payment never is to the millisecond).
 */
export function paidWhen(iso: string) {
  const d = new Date(iso);
  return d.getTime() % 86_400_000 === 23_400_000 ? PAID_DAY.format(d) : PAID_AT.format(d);
}

/** A match one of my payments paid for (my_payment_matches). */
export interface PaidFor { opponent: string | null; match_date: string }

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dayOf = (d: string) => DAY.format(new Date(`${d}T12:00:00+05:30`));

/**
 * "For Royal Strikers | 4 Nov", "For Royal Strikers (4 Nov), Thunder XI (28 Oct)", "For 3 matches",
 * or "Paid ahead" for a payment that reached past every match owed. Text only (owner, 26 Nov 2026).
 * Null for payments it doesn't apply to (pay-backs, write-offs, rejected).
 */
export function paidForLabel(p: { direction: string; method: string; status: string }, matches: PaidFor[] | undefined) {
  if (p.direction !== "in" || (p.method !== "upi" && p.method !== "cash") || p.status === "rejected") return null;
  const list = matches ?? [];
  const opp = (m: PaidFor) => m.opponent?.trim() || "Match";
  if (list.length === 0) return "Paid ahead";
  if (list.length === 1) return `For ${opp(list[0])} | ${dayOf(list[0].match_date)}`;
  if (list.length === 2) return `For ${list.map((m) => `${opp(m)} (${dayOf(m.match_date)})`).join(", ")}`;
  return `For ${list.length} matches`;
}

/** On a player's In Review card, for the captain (16 Dec 2026): how many payments he took back lately. */
export function takenBackText(count: number): string {
  return `Took back ${count} payment${count === 1 ? "" : "s"} in the last 30 days`;
}
