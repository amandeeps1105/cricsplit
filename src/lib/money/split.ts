/**
 * Expense splitting.
 *
 * All money is handled as integer paise (₹1 = 100 paise) so there is never
 * any floating-point drift. Each share is rounded to a whole rupee, and the
 * rupee or two left over from rounding goes to one "absorber" so the shares
 * always add up exactly to the bill.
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
   * Who absorbs the rounding difference, in order of preference (normally:
   * treasurer, then the person who paid). Only players paying a normal share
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
  // Nearest rupee per head (halves round up). If the bill is so small that
  // this would push the absorber below zero (e.g. ₹10 across 12 players),
  // round down instead so the absorber covers the remainder.
  let perHead = idiv(2 * remainder + n * RUPEE, 2 * n * RUPEE) * RUPEE;
  if (remainder - perHead * (n - 1) < 0) {
    perHead = idiv(remainder, n * RUPEE) * RUPEE;
  }
  for (const share of shares) if (normal.includes(share.playerId)) share.amountPaise = perHead;

  const difference = remainder - perHead * n;
  if (difference !== 0) {
    const absorberId =
      absorberPreference.find((id): id is string => !!id && normal.includes(id)) ??
      [...normal].sort()[0];
    shares.find((s) => s.playerId === absorberId)!.amountPaise += difference;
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
