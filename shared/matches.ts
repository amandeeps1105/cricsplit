/** Match stages, the same on the website and in the app. */

export interface MatchLite {
  id: string;
  team_id: string;
  match_date: string;
  opponent: string | null;
  venue: string | null;
  status: "draft" | "finalized";
  finalized_at: string | null;
  first_finalized_at?: string | null;
  archived_at?: string | null;
}

export interface MatchProgress {
  due_paise: number; paid_paise: number; players_due: number; players_paid: number;
  my_share_paise: number | null; my_left_paise: number | null; my_in_review: boolean;
}

/** team_match_progress rows as a map, amounts as numbers. */
export function toProgressMap(rows: unknown) {
  const map = new Map<string, MatchProgress>();
  for (const r of (rows ?? []) as (MatchProgress & { match_id: string })[]) {
    map.set(r.match_id, {
      due_paise: Number(r.due_paise), paid_paise: Number(r.paid_paise), players_due: r.players_due, players_paid: r.players_paid,
      my_share_paise: r.my_share_paise === null ? null : Number(r.my_share_paise),
      my_left_paise: r.my_left_paise === null ? null : Number(r.my_left_paise), my_in_review: r.my_in_review,
    });
  }
  return map;
}

/** Archived: locked for good (14 days after first finalizing, or early by the captain). */
export function isArchived(m: Pick<MatchLite, "status" | "archived_at" | "first_finalized_at" | "finalized_at">, now = Date.now()) {
  if (m.archived_at) return true;
  const first = m.first_finalized_at ?? m.finalized_at;
  return m.status === "finalized" && !!first && now - new Date(first).getTime() >= 14 * 24 * 3600 * 1000;
}

/** "8 of 11 paid", or "Everyone paid". Whoever collects counts too, when he has a share (owner, 29 Dec 2026). */
export function paidCount(p: Pick<MatchProgress, "players_due" | "players_paid">) {
  return p.players_due > 1 && p.players_paid === p.players_due ? "Everyone paid" : `${p.players_paid} of ${p.players_due} paid`;
}

/** Everyone has paid this match (team-wide, the collector aside). */
export function matchSettled(p: Pick<MatchProgress, "due_paise" | "paid_paise"> | undefined) {
  return !!p && p.paid_paise >= p.due_paise;
}

/**
 * The "Archived" label (owner, 26 Nov 2026): only once the match is locked (isArchived) AND
 * everyone has paid. Locked but still collecting shows "Match Locked | Collecting".
 * The lock itself (no reopen, fixes as adjustments) still starts at 14 days.
 */
export function lockLabel(m: Pick<MatchLite, "status" | "archived_at" | "first_finalized_at" | "finalized_at">,
  p: Pick<MatchProgress, "due_paise" | "paid_paise"> | undefined, now = Date.now()) {
  if (!isArchived(m, now)) return null;
  return matchSettled(p) ? ("archived" as const) : ("locked" as const);
}

export type Stage = "draft" | "collecting" | "review" | "settled";

/**
 * Draft (costs still going in), Collecting (someone still owes; for a player: he
 * still owes), In Review (his payment is waiting for approval) or Settled.
 */
export function matchStage(m: Pick<MatchLite, "status">, manager: boolean, p: MatchProgress | undefined): Stage {
  if (m.status === "draft") return "draft";
  if (manager) return p && p.paid_paise < p.due_paise ? "collecting" : "settled";
  if (p?.my_left_paise && p.my_left_paise > 0) return p.my_in_review ? "review" : "collecting";
  return "settled";
}

/** The little tag on a match row. */
export function stageTag(stage: Stage, manager: boolean, played: boolean, archived: boolean, waived = false) {
  if (stage === "draft") return { tone: "muted" as const, text: "Draft" };
  if (stage === "collecting") return { tone: "gold" as const, text: manager ? "Collecting" : "To pay" };
  if (stage === "review") return { tone: "gold" as const, text: "In Review" };
  if (!played && !manager) return { tone: "muted" as const, text: "Didn't play" };
  // He played but pays nothing: waived, not "Paid" (owner, 6 Dec 2026).
  if (waived && !manager) return { tone: "gold" as const, text: "Waived" };
  if (archived) return { tone: "muted" as const, text: "Archived" };
  return { tone: "green" as const, text: manager ? "Settled" : "Paid" };
}
