/**
 * Expense splitting.
 *
 * All money is handled as integer paise (₹1 = 100 paise) so there is never
 * any floating-point drift. Each normal share is rounded down to a whole
 * rupee. The whole rupees left over (always fewer than the players sharing)
 * go out ₹1 each: first to one "absorber" (the captain, else the person who
 * paid), then to the others in list order. Any paise go to the absorber too,
 * so the shares always add up exactly to the bill.
 */

export type SplitType = "all" | "selected" | "single";

/**
 * Per-player change to an expense:
 * - fixed:  the captain/treasurer reduced this player's fee to a set amount.
 * - waived: the player pays nothing for this expense.
 * The rest of the bill is split equally among everyone else sharing it.
 */
export type Adjustment = { type: "fixed"; amountPaise: number } | { type: "waived" };

export interface SplitInput {
  /** Total bill in paise. Must be a positive integer. */
  amountPaise: number;
  /** Everyone marked as playing in the match. */
  participantIds: string[];
  splitType: SplitType;
  /**
   * For "selected": the players who share this expense (e.g. those who ate).
   * For "single": exactly one player.
   * Ignored for "all".
   */
  selectedIds?: string[];
  /** Reduced or waived fees, by player id. Players must be among the sharers. */
  adjustments?: Record<string, Adjustment>;
  /**
   * Who gets the first leftover rupee and any paise, in order of preference
   * (normally: captain, then the person who paid). Only players paying a normal share
   * can absorb. Falls back to the normal sharer with the smallest id.
   */
  absorberPreference?: (string | null | undefined)[];
}

export interface Share {
  playerId: string;
  amountPaise: number;
}

export class SplitError extends Error {}

const RUPEE = 100;

/** Integer floor division for non-negative numbers (no floating-point rounding). */
function idiv(a: number, b: number): number {
  return (a - (a % b)) / b;
}

export function splitExpense(input: SplitInput): Share[] {
  const { amountPaise, participantIds, splitType } = input;

  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new SplitError("Amount must be a positive whole number of paise.");
  }
  const participants = unique(participantIds);
  if (participants.length === 0) {
    throw new SplitError("Mark at least one player as playing first.");
  }

  let sharers: string[];
  if (splitType === "all") {
    sharers = participants;
  } else {
    const selected = unique(input.selectedIds ?? []);
    const outsiders = selected.filter((id) => !participants.includes(id));
    if (outsiders.length > 0) {
      throw new SplitError("Only players marked as playing can share an expense.");
    }
    if (splitType === "single" && selected.length !== 1) {
      throw new SplitError("A single-player expense needs exactly one player.");
    }
    if (selected.length === 0) {
      throw new SplitError("Pick at least one player for this expense.");
    }
    sharers = participants.filter((id) => selected.includes(id));
  }

  const adjustments = input.adjustments ?? {};
  for (const id of Object.keys(adjustments)) {
    if (!sharers.includes(id)) {
      throw new SplitError("You can only reduce or waive the fee of a player sharing this expense.");
    }
  }

  return allocate(
    amountPaise,
    sharers.map((playerId) => ({ playerId, adjustment: adjustments[playerId] })),
    input.absorberPreference ?? [],
  );
}

/**
 * The core split, shared logic with the database function compute_split.
 * Keep the two identical: supabase/tests/split_parity.mjs checks they agree.
 * `sharers` must be in the match's player-list order (shared/player-order.ts):
 * leftover rupees go out in that order.
 */
export function allocate(
  amountPaise: number,
  sharers: { playerId: string; adjustment?: Adjustment }[],
  absorberPreference: (string | null | undefined)[],
): Share[] {
  let fixedTotal = 0;
  for (const s of sharers) {
    if (s.adjustment?.type === "fixed") {
      const a = s.adjustment.amountPaise;
      if (!Number.isInteger(a) || a < 0) throw new SplitError("A reduced fee must be zero or more.");
      fixedTotal += a;
    }
  }
  const remainder = amountPaise - fixedTotal;
  if (remainder < 0) {
    throw new SplitError("The reduced fees add up to more than the bill.");
  }

  const normal = sharers.filter((s) => !s.adjustment).map((s) => s.playerId);
  if (normal.length === 0 && remainder > 0) {
    throw new SplitError("At least one player has to pay the rest of this bill.");
  }

  const shares: Share[] = sharers.map((s) => ({
    playerId: s.playerId,
    amountPaise: s.adjustment?.type === "fixed" ? s.adjustment.amountPaise : 0,
  }));
  if (normal.length === 0) return shares;

  const n = normal.length;
  // Everyone on a normal share is rounded DOWN to the rupee. What's left is
  // less than ₹1 per head: the whole rupees go out one each, absorber (normally
  // the captain) first, then the others in list order; the paise go to the
  // absorber (owner, 18 Dec 2026). So the absorber never pays less than anyone
  // else on a normal share, and shares differ by at most ₹1 (₹1.99 with paise).
  const perHead = idiv(remainder, n * RUPEE) * RUPEE;
  for (const share of shares) if (normal.includes(share.playerId)) share.amountPaise = perHead;

  const difference = remainder - perHead * n;
  if (difference !== 0) {
    const absorberId =
      absorberPreference.find((id): id is string => !!id && normal.includes(id)) ??
      [...normal].sort()[0];
    const queue = [absorberId, ...normal.filter((id) => id !== absorberId)];
    const extra = new Set(queue.slice(0, idiv(difference, RUPEE)));
    for (const share of shares) {
      if (extra.has(share.playerId)) share.amountPaise += RUPEE;
      if (share.playerId === absorberId) share.amountPaise += difference % RUPEE;
    }
  }
  return shares;
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

/** "₹1,234" or "₹1,234.50" */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / RUPEE);
  const rest = abs % RUPEE;
  const formatted = rupees.toLocaleString("en-IN");
  return `${sign}₹${formatted}${rest ? "." + String(rest).padStart(2, "0") : ""}`;
}

/** Parses user input like "1,250" or "1250.5" into paise. Returns null if invalid. */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * RUPEE + Number(fraction.padEnd(2, "0"));
}
