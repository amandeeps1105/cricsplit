// The ⓘ tips: one text for the website (src/components/Tip.tsx) and the app (mobile/src/components/InfoTip.tsx).
/** One explained term, shown as "**Term:** meaning" on its own line. */
export type TipTerm = { term: string; text: string };
/** A tip is a short paragraph, or a list of terms with an optional closing note. */
export type TipContent = string | { terms: TipTerm[]; note?: string };

/** Short answers for the ⓘ tips, in one place so the wording stays consistent. */
export const TIPS = {
  form: "Form (A+ to E) shows how quickly you pay. Paying within 3 days of a match being finalized counts as on time; recent matches count most.",
  inReview: "You've told the captain you paid. It stays In Review until the captain or treasurer checks the money arrived and approves it.",
  utr: "The 12-digit number your UPI app shows for a payment: UPI reference, UTR or UPI transaction ID. Open the payment in your app to copy it.",
  stages: {
    terms: [
      { term: "Draft", text: "costs still being added, nobody owes yet." },
      { term: "Collecting", text: "finalized, some still owe." },
      { term: "Settled", text: "everyone has paid." },
      { term: "Match Locked", text: "14 days after finalizing, a match can't be reopened; fixes are added as adjustments." },
      { term: "Archived", text: "locked and everyone has paid." },
    ],
    note: "Payments clear your oldest match first.",
  },
  writeOff: {
    terms: [
      { term: "Forgive", text: "the team lets them off; it doesn't count against their Form." },
      { term: "Give up", text: "they won't pay; it counts as unpaid and their number can't rejoin for 6 months." },
    ],
  },
  shares: {
    terms: [
      { term: "Waived", text: "this player pays nothing for this match (or for the cost in brackets, like Ground) and the others share it. The reason is shown after it." },
      { term: "Reduced fee", text: "the captain set a smaller amount for this player for that cost, with the reason." },
      { term: "Waiver removed", text: "the player was waived, then asked to pay again." },
      { term: "Paid / Not paid", text: "whether that player has paid his share of this match. Payments clear each player's oldest match first." },
    ],
  },
  archived: "Archived matches are locked for good and everyone has paid. Anything to fix is added as an adjustment, with a reason.",
  locked: "This match is locked: 14 days have passed since it was finalized, so it can't be reopened and fixes are added as adjustments. Some players still owe; it shows Archived once everyone has paid.",
  adjustment: {
    terms: [
      { term: "Extra cost", text: "something the captain forgot to add. It's owed now, by the players it's for." },
      { term: "Refund", text: "money given back to the team. It comes off what you owe, or off your next dues." },
      { term: "Big extra cost", text: "more than the whole match cost. You get 48 hours to question it before it counts." },
    ],
    note: "Adjustments never affect Form.",
  },
  split: {
    terms: [
      { term: "Everyone", text: "the whole team shares the cost equally. You can reduce or waive a player's share here. Used for ground, balls, umpire." },
      { term: "Some players", text: "only the ticked players share it. Used for food, drinks." },
      { term: "One player", text: "one person pays the full amount." },
    ],
    note: "If it doesn't split evenly, the extra rupees go out ₹1 each, to the captain first (or the person who paid, if the captain isn't in it), then down the player list.",
  },
  draft: "A draft is a match still being set up. Nobody owes anything until the captain or treasurer finalizes it.",
} satisfies Record<string, TipContent>;
export type TipKey = keyof typeof TIPS;
