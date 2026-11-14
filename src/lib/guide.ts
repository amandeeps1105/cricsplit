/**
 * "How CricSplit works": one picture and 3 short steps per topic. The pictures
 * (public/guide/<id>.webp) are taken automatically from the test copy with made-up
 * players: `npm run e2e:up && npm run guide:shots`. Re-run whenever a screen changes.
 */
export interface GuideTopic {
  id: string;
  title: string;
  steps: [string, string, string];
}

export const PLAYER_GUIDE: GuideTopic[] = [
  {
    id: "player-owe",
    title: "See what you owe",
    steps: [
      "Open your team from Home or Teams.",
      "The top card shows what you owe in total; each match below shows your share.",
      "Matches you still owe for come first. Paid ones move down under Paid & done.",
    ],
  },
  {
    id: "player-pay",
    title: "Pay with your UPI app",
    steps: [
      "Tap Pay on your team.",
      "Pick your app: Google Pay, PhonePe, Paytm or CRED. It opens with the amount filled in.",
      "Pay in the app as usual. Your last app comes first next time.",
    ],
  },
  {
    id: "player-utr",
    title: "Tell the captain you've paid",
    steps: [
      "Come back to CricSplit and choose the app you used.",
      "Copy the 12-digit UTR from the payment in your app and paste it.",
      "Submit. It shows In Review until the captain or treasurer approves it.",
    ],
  },
  {
    id: "player-form",
    title: "Your Form",
    steps: [
      "Form is a rating from A+ to E for how quickly you pay.",
      "Paying within 3 days of a match being finalized counts as on time.",
      "Recent matches count most, so you can always improve.",
    ],
  },
];

export const CAPTAIN_GUIDE: GuideTopic[] = [
  {
    id: "captain-match",
    title: "Create a match",
    steps: [
      "Tap + in the bottom bar, or New Match on your team.",
      "Enter the opponent and date. Last match's players are already ticked.",
      "Untick anyone who didn't play, then Create match.",
    ],
  },
  {
    id: "captain-cost",
    title: "Add costs and split them",
    steps: [
      "On the match, tap Add cost: ground, balls, food and so on.",
      "Choose who paid it and who shares it: everyone, some players, or one player.",
      "Lower someone's share or waive them if needed, with a reason.",
    ],
  },
  {
    id: "captain-finalize",
    title: "Finalize and remind",
    steps: [
      "When every cost is in, tap Finalize and share dues. Now players owe.",
      "Share all dues in your team's WhatsApp group in one tap.",
      "Later, Remind unpaid sends a message listing only who still owes. CricSplit also reminds them by itself.",
    ],
  },
  {
    id: "captain-approve",
    title: "Approve payments",
    steps: [
      "Payments players submit appear under In Review on your team's Payments.",
      "Check the money arrived in your UPI app (the UTR helps), then Approve.",
      "Didn't arrive? Mark it Not received. Cash in hand? Record a cash payment.",
    ],
  },
  {
    id: "captain-team",
    title: "Run your squad",
    steps: [
      "Team profile: add players by mobile number; new players get a WhatsApp invite.",
      "Pick a treasurer if someone else collects the money.",
      "Switch automatic WhatsApp reminders on or off for your team.",
    ],
  },
];
