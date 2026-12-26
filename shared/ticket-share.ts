import { formatRupees } from "./money/split";

/** The signed-in player's part in a match. */
export interface MyPart {
  paise: number;
  /** He was ticked as playing. */
  played: boolean;
  /** Waived for the whole match. */
  waived: boolean;
  /** One of the costs was waived / set to a reduced fee for him. */
  someWaived: boolean;
  reduced: boolean;
}

/**
 * "Your Share" on a finished match's ticket, and what the sign beside it says (owner, 26 Dec 2026). A match is only
 * finished once everyone has paid, so there's no "Not Paid" here.
 */
export function ticketShare(my: MyPart | undefined, collects: boolean): { text: string; label: string | null } {
  if (!my || (!my.played && my.paise === 0)) return { text: "Didn't play", label: null };
  const text = formatRupees(my.paise);
  if (my.paise === 0) return { text, label: my.waived || my.someWaived ? "Waived" : null };
  const paid = collects ? "You collect the money" : "Paid";
  return { text, label: my.reduced ? `Reduced, ${paid}` : my.someWaived ? `Partly waived, ${paid}` : paid };
}
