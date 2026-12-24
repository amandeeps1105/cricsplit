/**
 * Pay Grade: a public A+ to E rating of how quickly a player clears dues.
 *
 * Rules (agreed in the spec):
 * - Every finalized match where a player's share is above ₹0 is one "due".
 * - The clock starts when the match is finalized, not on the match date.
 * - A due counts as paid at the moment the player's credits with that team
 *   (upfront spends + approved payments - reimbursements) first cover all
 *   of their dues up to and including it, oldest first. Payment time is the
 *   moment the player said he paid (locked when he submits), not when the
 *   treasurer approved it.
 * - "In Review": a due that only a not-yet-approved payment covers is left
 *   out of the grade until the captain or treasurer decides. Approved: it
 *   counts as paid at the locked time. Not received: it's unpaid again.
 * - Each payment marked "Not received" adds one extra late mark (0 points)
 *   at the time it was rejected, so a fake UTR costs more than paying late.
 * - Unpaid dues count at their current delay.
 * - Points = weighted average over the last 20 dues, newest weighted most
 *   (1, 0.9, 0.81, ...), turned into a grade:
 *     A+  not a single late payment (all within 3 days) and nothing overdue
 *     A   points >= 0.80    B >= 0.60    C >= 0.40    D >= 0.20    E below
 * - Unpaid dues always count at full weight, however old they are, so a
 *   player can't outrun a debt by playing enough matches elsewhere.
 * - Rated from the first due. Below 5 dues the app shows "based on N matches".
 */

export const MIN_DUES_FOR_SCORE = 1;
/** Below this many dues the grade is shown with "based on N matches". */
export const PROVISIONAL_BELOW = 5;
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
  /** A payment the player submitted that the captain/treasurer hasn't approved yet. */
  inReview?: boolean;
}

export interface ResolvedDue extends Due {
  paidAt: Date | null;
  /** Covered only by a payment still In Review: left out of the grade for now. */
  inReview: boolean;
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

/** "Same day", "2.5 days" (average time to pay). */
export function payTime(days: number | null | undefined) {
  if (days === null || days === undefined) return "–";
  const d = Number(days);
  if (d < 1) return "Same day";
  const r = Math.round(d * 10) / 10;
  return `${r} day${r === 1 ? "" : "s"}`;
}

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

    // Running credit totals after each event: approved only, and approved + In Review.
    const approved: { at: Date; total: number }[] = [];
    const withReview: { at: Date; total: number }[] = [];
    let a = 0;
    let all = 0;
    for (const c of teamCredits) {
      all += c.amountPaise;
      withReview.push({ at: c.at, total: all });
      if (!c.inReview) {
        a += c.amountPaise;
        approved.push({ at: c.at, total: a });
      }
    }

    let cumulativeDue = 0;
    for (const due of teamDues) {
      cumulativeDue += due.amountPaise;
      const coveredAt = approved.find((t) => t.total >= cumulativeDue)?.at ?? null;
      const inReview = coveredAt === null && withReview.some((t) => t.total >= cumulativeDue);
      const paidAt =
        coveredAt === null ? null : new Date(Math.max(coveredAt.getTime(), due.finalizedAt.getTime()));
      const end = paidAt ?? now;
      const daysToPay = Math.max(0, Math.floor((end.getTime() - due.finalizedAt.getTime()) / DAY_MS));
      out.push({ ...due, paidAt, inReview, daysToPay, points: pointsForDays(daysToPay) });
    }
  }

  return out.sort((a, b) => b.finalizedAt.getTime() - a.finalizedAt.getTime());
}

/**
 * @param notReceived when the captain/treasurer marked a submitted payment "Not received"
 *   (each is one extra late mark).
 */
export function computePayGrade(
  dues: Due[],
  credits: CreditEvent[],
  now: Date = new Date(),
  notReceived: Date[] = [],
): PayGradeResult {
  const resolved = resolveDues(dues, credits, now); // newest first
  const counted = resolved.filter((d) => !d.inReview);
  const duesCount = counted.length;

  const paid = counted.filter((d) => d.paidAt !== null);
  const decided = counted.filter((d) => d.paidAt !== null || d.daysToPay > ON_TIME_DAYS);
  const onTimePct = decided.length
    ? Math.round((100 * decided.filter((d) => d.paidAt !== null && d.daysToPay <= ON_TIME_DAYS).length) / decided.length)
    : null;
  const avgDaysToPay = paid.length
    ? Math.round((10 * paid.reduce((sum, d) => sum + d.daysToPay, 0)) / paid.length) / 10
    : null;

  if (duesCount < MIN_DUES_FOR_SCORE) {
    return { rated: false, grade: null, points: null, duesCount, onTimePct, avgDaysToPay, resolved };
  }

  // Dues and late marks together, newest first.
  const items = [
    ...counted.map((d) => ({ at: d.finalizedAt, unpaid: d.paidAt === null, late: d.daysToPay > ON_TIME_DAYS, points: d.points })),
    ...notReceived.map((at) => ({ at, unpaid: false, late: true, points: 0 })),
  ].sort((x, y) => y.at.getTime() - x.at.getTime());

  let weighted = 0;
  let weights = 0;
  let neverLate = true;
  items.forEach((d, i) => {
    if (i >= SCORE_WINDOW && !d.unpaid) return;
    if (d.late) neverLate = false; // paid late, unpaid and already overdue, or a "Not received" mark
    const w = d.unpaid ? 1 : RECENCY_DECAY ** i;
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

/** The flame's line on Profile and the player's card: his latest matches, each paid within 3 days (owner, 24 Dec 2026; was "23 on time in a row"). */
export const streakText = (n: number) => `Last ${n} matches paid on time`;
