/**
 * Reasons for waiving or reducing a player's fee (and for undoing a waiver).
 * Same rules as the database (public.waiver_reason_problem in
 * supabase/migrations/20261206100000_waiver_reasons.sql): keep the two in step.
 * Pure: no React, no database.
 */

/** Quick picks for Waive and Reduce fee (per cost and whole match). */
export const WAIVE_PICKS = [
  "Player of the match",
  "Played only part of the match",
  "Guest / trial player",
  "Birthday",
  "Student / not earning",
  "Injured",
] as const;

/** Quick picks for Undo waiver (a reason is optional there). */
export const UNDO_PICKS = ["He asked to pay", "Waiver given to someone else", "Waived by mistake"] as const;

/** The last choice in the pick list: opens a box to type the reason. */
export const SOMETHING_ELSE = "Something else…";

/** Typed reasons that say nothing. Compared with letters and spaces only, lower case. */
export const JUNK_REASONS = [
  "na", "n a", "nil", "none", "null", "nothing", "no", "yes", "ok", "okay", "test", "testing", "abc", "abcd", "asdf",
  "qwerty", "xyz", "idk", "dunno", "hmm", "hmmm", "no reason", "reason", "waive", "waived", "waiver", "reduce",
  "reduced", "fee", "free", "blah", "aaaa", "same", "etc",
] as const;

/** The letters of a reason, lower case (reasons are English only: the database allows nothing else). */
function letters(text: string) {
  return [...text.toLowerCase().replace(/[^a-z]/g, "")];
}

/**
 * Why a reason isn't accepted, or null when it's fine.
 * Needs 4+ letters, 2+ different letters, and not a junk word ("na", "test", "no reason"…).
 */
export function waiverReasonProblem(reason: string | null | undefined): string | null {
  const text = (reason ?? "").trim();
  if (!text) return "Pick or type a reason.";
  if (text === SOMETHING_ELSE) return "Type the reason.";
  const l = letters(text);
  if (l.length < 4 || new Set(l).size < 2) return "Write a real reason (at least 4 letters).";
  const words = text.toLowerCase().replace(/[^a-z]+/g, " ").trim();
  const junk = JUNK_REASONS as readonly string[];
  if (junk.includes(words) || junk.includes(words.replace(/ /g, ""))) return "Write a real reason, e.g. “Player of the match”.";
  return null;
}

/** An Undo waiver reason: optional, but if one is given it must pass the same rules. */
export function undoReasonProblem(reason: string | null | undefined): string | null {
  return (reason ?? "").trim() ? waiverReasonProblem(reason) : null;
}
