/** Two-line answers for the ⓘ tips, in one place so the wording stays consistent. */
export const TIPS = {
  form: "Form (A+ to E) shows how quickly you pay. Paying within 3 days of a match being finalized counts as on time; recent matches count most.",
  inReview: "You've told the captain you paid. It stays In Review until the captain or treasurer checks the money arrived and approves it.",
  utr: "The 12-digit number your UPI app shows for a payment: UPI reference, UTR or UPI transaction ID. Open the payment in your app to copy it.",
  stages: "Draft: costs still being added, nobody owes yet. Collecting: finalized, some still owe. Settled: everyone has paid. Payments clear your oldest match first.",
  writeOff: "Forgive: the team lets them off; it doesn't count against their Form. Give up: they won't pay; it counts as unpaid and their number can't rejoin for 6 months.",
  shares: "Waived: this player pays nothing for this match and the others share it. Reduced fee: the captain set a smaller amount for this player.",
  draft: "A draft is a match still being set up. Nobody owes anything until the captain or treasurer finalizes it.",
} as const;
export type TipKey = keyof typeof TIPS;
