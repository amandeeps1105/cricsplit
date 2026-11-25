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
  note: string | null;
  status: "claimed" | "confirmed" | "rejected";
  paid_at: string;
  rejected_reason: string | null;
  rejected_at?: string | null;
  claimed_by_player?: boolean;
  not_received?: boolean;
  /** When it was approved or recorded (the 30-day Reverse lock counts from here). */
  confirmed_at?: string | null;
}

/** A payment's chip on the Pay screen and in "Your payments". */
export function paymentStatus(p: Pick<PaymentRow, "status" | "not_received">) {
  if (p.status === "claimed") return { label: "In Review", tone: "gold" } as const;
  if (p.status === "confirmed") return { label: "Paid", tone: "green" } as const;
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
export function undoable(p: { status: string; rejected_at?: string | null }, now: number) {
  return p.status === "rejected" && !!p.rejected_at && now - new Date(p.rejected_at).getTime() < 7 * 24 * 3600 * 1000;
}

/** Captains and treasurers can reverse an approved payment for 30 days after it was approved. */
export const REVERSE_DAYS = 30;

/** Can this approved payment still be reversed? The admin always can (the database says the same). */
export function reversible(p: { status: string; method: string; paid_at: string; confirmed_at?: string | null }, now: number, admin = false) {
  if (p.status !== "confirmed" || p.method === "write_off") return false;
  if (admin) return true;
  return now - new Date(p.confirmed_at ?? p.paid_at).getTime() < REVERSE_DAYS * 24 * 3600 * 1000;
}

/** The note shown in place of Reverse once it's locked. */
export const REVERSE_LOCKED_NOTE = `Locked: approved more than ${REVERSE_DAYS} days ago. Contact the admin if something's wrong.`;

/** The date a recorded payment counts from: midday India time on the chosen day, never in the future. */
export function recordedAt(date: string, now = new Date()) {
  const at = `${date}T12:00:00+05:30`;
  return new Date(at) > now ? now.toISOString() : at;
}
