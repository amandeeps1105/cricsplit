import { formatRupees } from "./money/split";

/**
 * Pay Back waits for the money (owner, 11 Dec 2026): the collector pays a player back once he
 * holds enough team money to cover him, not out of his own pocket by default. Until then the
 * button is off, with how much is in hand; "Pay from my own pocket" settles early on purpose.
 * Shared with the app (0.5.3).
 */
export function payBackReady(holdingPaise: number, owedPaise: number) {
  const held = Math.max(0, holdingPaise);
  return { ready: owedPaise > 0 && held >= owedPaise, held };
}

/** "Team money in hand: ₹11 of the ₹25 needed. Pay back once the others pay." */
export function payBackWaitText(heldPaise: number, owedPaise: number) {
  return heldPaise > 0
    ? `Team money in hand: ${formatRupees(heldPaise)} of the ${formatRupees(owedPaise)} needed. Pay back once the others pay.`
    : `No team money in hand yet for the ${formatRupees(owedPaise)}. Pay back once the others pay.`;
}

/** The question before paying early: "Pay Rahul ₹25 from your own money now?" */
export function ownPocketQuestion(firstName: string, owedPaise: number) {
  return `Pay ${firstName} ${formatRupees(owedPaise)} from your own money now? The team pays you back as players pay.`;
}
