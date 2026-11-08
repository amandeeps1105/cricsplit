/**
 * Pay Grade: a public A+ to E rating of how quickly a player clears dues.
 *
 * Rules (agreed in the spec):
 * - Every finalized match where a player's share is above ₹0 is one "due".
 * - The clock starts when the match is finalized, not on the match date.
 * - A due counts as paid at the moment the player's credits with that team
 *   (upfront spends + confirmed payments - reimbursements) first cover all
 *   of their dues up to and including it, oldest first. Payment time is the
 *   moment the player claimed it (or the cash date), not when the treasurer
 *   confirmed it.
 * - Unpaid dues count at their current delay, so the score drops while a
 *   payment is pending.
 * - Points = weighted average over the last 20 dues, newest weighted most
 *   (1, 0.9, 0.81, ...), turned into a grade:
 *     A+  not a single late payment (all within 3 days) and nothing overdue
 *     A   points >= 0.80    B >= 0.60    C >= 0.40    D >= 0.20    E below
 * - Unpaid dues always count at full weight, however old they are, so a
 *   player can't outrun a debt by playing enough matches elsewhere.
 * - Needs at least 5 dues to be rated.
 */

export const MIN_DUES_FOR_SCORE = 5;
export const SCORE_WINDOW = 20;
export const RECENCY_DECAY = 0.9;
export const ON_TIME_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Due {
  teamId: string;
  matchId: string;
  finalizedAt: Date;
  amountPaise: number;
}

export interface CreditEvent {
  teamId: string;
  at: Date;
  /** Positive for upfront spends and payments in, negative for reimbursements. */
  amountPaise: number;
}

export interface ResolvedDue extends Due {
  paidAt: Date | null;
  daysToPay: number;
  points: number;
}

export type Grade = "A+" | "A" | "B" | "C" | "D" | "E";

export const GRADES: Grade[] = ["A+", "A", "B", "C", "D", "E"];

export const GRADE_LABELS: Record<Grade, string> = {
  "A+": "Exceptional",
  A: "Excellent",
  B: "Good",
  C: "Average",
  D: "Slow",
  E: "Very slow",
};

export const GRADE_HINTS: Record<Grade, string> = {
  "A+": "Never paid late",
  A: "Pays within a day or two",
  B: "Usually pays within the week",
  C: "Often takes a week or more",
  D: "Regularly pays late",
  E: "Rarely pays on time",
};

export interface PayGradeResult {
  rated: boolean;
  grade: Grade | null;
  /** Weighted average points, 0-100. Useful for sorting; not shown to players. */
  points: number | null;
  duesCount: number;
  onTimePct: number | null;
  avgDaysToPay: number | null;
  resolved: ResolvedDue[];
}

export function pointsForDays(days: number): number {
  if (days <= 1) return 1;
  if (days <= 3) return 0.85;
  if (days <= 7) return 0.65;
  if (days <= 14) return 0.35;
  if (days <= 30) return 0.1;
  return 0;
}

export function gradeFor(averagePoints: number, neverLate: boolean): Grade {
  if (neverLate) return "A+";
  if (averagePoints >= 0.8) return "A";
  if (averagePoints >= 0.6) return "B";
  if (averagePoints >= 0.4) return "C";
  if (averagePoints >= 0.2) return "D";
  return "E";
}

/** Works out when each due was cleared, team by team, oldest due first. */
export function resolveDues(dues: Due[], credits: CreditEvent[], now: Date): ResolvedDue[] {
  const teams = new Set(dues.filter((d) => d.amountPaise > 0).map((d) => d.teamId));
  const out: ResolvedDue[] = [];

  for (const teamId of teams) {
    const teamDues = dues
      .filter((d) => d.teamId === teamId && d.amountPaise > 0)
      .sort((a, b) => a.finalizedAt.getTime() - b.finalizedAt.getTime() || a.matchId.localeCompare(b.matchId));
    const teamCredits = credits
      .filter((c) => c.teamId === teamId)
      .sort((a, b) => a.at.getTime() - b.at.getTime());

    // Running credit total after each event.
    const timeline: { at: Date; total: number }[] = [];
    let total = 0;
    for (const c of teamCredits) {
      total += c.amountPaise;
      timeline.push({ at: c.at, total });
    }

    let cumulativeDue = 0;
    for (const due of teamDues) {
      cumulativeDue += due.amountPaise;
      const coveredAt = timeline.find((t) => t.total >= cumulativeDue)?.at ?? null;
      const paidAt =
        coveredAt === null ? null : new Date(Math.max(coveredAt.getTime(), due.finalizedAt.getTime()));
      const end = paidAt ?? now;
      const daysToPay = Math.max(0, Math.floor((end.getTime() - due.finalizedAt.getTime()) / DAY_MS));
      out.push({ ...due, paidAt, daysToPay, points: pointsForDays(daysToPay) });
    }
  }

  return out.sort((a, b) => b.finalizedAt.getTime() - a.finalizedAt.getTime());
}

export function computePayGrade(dues: Due[], credits: CreditEvent[], now: Date = new Date()): PayGradeResult {
  const resolved = resolveDues(dues, credits, now); // newest first
  const duesCount = resolved.length;

  const paid = resolved.filter((d) => d.paidAt !== null);
  const decided = resolved.filter((d) => d.paidAt !== null || d.daysToPay > ON_TIME_DAYS);
  const onTimePct = decided.length
    ? Math.round((100 * decided.filter((d) => d.paidAt !== null && d.daysToPay <= ON_TIME_DAYS).length) / decided.length)
    : null;
  const avgDaysToPay = paid.length
    ? Math.round((10 * paid.reduce((sum, d) => sum + d.daysToPay, 0)) / paid.length) / 10
    : null;

  if (duesCount < MIN_DUES_FOR_SCORE) {
    return { rated: false, grade: null, points: null, duesCount, onTimePct, avgDaysToPay, resolved };
  }

  let weighted = 0;
  let weights = 0;
  let neverLate = true;
  resolved.forEach((d, i) => {
    const unpaid = d.paidAt === null;
    if (i >= SCORE_WINDOW && !unpaid) return;
    if (d.daysToPay > ON_TIME_DAYS) neverLate = false; // paid late, or unpaid and already overdue
    const w = unpaid ? 1 : RECENCY_DECAY ** i;
    weighted += w * d.points;
    weights += w;
  });
  const average = weighted / weights;

  return {
    rated: true,
    grade: gradeFor(average, neverLate),
    points: Math.round(100 * average),
    duesCount,
    onTimePct,
    avgDaysToPay,
    resolved,
  };
}
