/**
 * Expense splitting.
 *
 * All money is handled as integer paise (₹1 = 100 paise) so there is never
 * any floating-point drift. Each share is rounded to a whole rupee, and the
 * rupee or two left over from rounding goes to one "absorber" so the shares
 * always add up exactly to the bill.
 */

export type SplitType = "all" | "selected" | "single";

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
  /**
   * Who absorbs the rounding difference, in order of preference. The first
   * id that is among the sharers is used (normally: treasurer, then the
   * person who paid). Falls back to the first sharer.
   */
  absorberPreference?: (string | null | undefined)[];
}

export interface Share {
  playerId: string;
  amountPaise: number;
}

export class SplitError extends Error {}

const RUPEE = 100;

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
    // Keep the participant order so results are stable.
    sharers = participants.filter((id) => selected.includes(id));
  }

  const n = sharers.length;
  // Round each share to the nearest rupee. If the bill is so small that this
  // would push the absorber below zero (e.g. ₹10 across 12 players), round
  // down instead so the absorber covers the remainder.
  let perHead = Math.round(amountPaise / n / RUPEE) * RUPEE;
  if (amountPaise - perHead * (n - 1) < 0) {
    perHead = Math.floor(amountPaise / n / RUPEE) * RUPEE;
  }
  const shares: Share[] = sharers.map((playerId) => ({ playerId, amountPaise: perHead }));

  const difference = amountPaise - perHead * n;
  if (difference !== 0) {
    const absorberId =
      (input.absorberPreference ?? []).find((id): id is string => !!id && sharers.includes(id)) ??
      sharers[0];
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
