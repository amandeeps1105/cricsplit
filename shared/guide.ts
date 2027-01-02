/**
 * "How CricSplit works": one picture and 3 short steps per topic. The pictures
 * (public/guide/<id>.webp, and <id>-night.webp) are taken automatically from the test copy with made-up
 * players: `npm run e2e:up && npm run guide:shots`. Re-run whenever a screen changes.
 */
export interface GuideTopic {
  id: string;
  title: string;
  steps: [string, string, string];
}

/** Where a Help picture is on the website: each has a day and a night one. */
export const guidePicture = (id: string, night: boolean) => `/guide/${id}${night ? "-night" : ""}.webp`;

export const PLAYER_GUIDE: GuideTopic[] = [
  {
    id: "player-owe",
    title: "See what you owe",
    steps: [
      "Open your team from Home or Teams.",
      "The amount at the top is what you owe in total; each match shows your share.",
      "Matches you still owe for come first. Paid ones move down under Paid & done, and later to Archived; swipe through them.",
    ],
  },
  {
    id: "player-pay",
    title: "Pay with your UPI app",
    steps: [
      "Tap Pay on your team, or open the QR code CricSplit sends you on WhatsApp when a match is finalized.",
      "Save the QR code. In Google Pay, PhonePe, Paytm or any UPI app, tap Scan, then the gallery icon, and pick it.",
      "The amount and reference fill in by themselves. Pay with your PIN as usual.",
    ],
  },
  {
    id: "player-utr",
    title: "Tell the captain you've paid",
    steps: [
      "Come back to CricSplit, tap I've Paid and choose the app you used.",
      "Tap Add payment screenshot and pick the screenshot your UPI app showed after paying (it shows the amount and the UTR). Can't upload it? Enter the 12-digit UTR instead. Quicker in the Android app: tap Share on the receipt itself and pick CricSplit.",
      "Slide Submit to the end. It shows In Review until the captain or treasurer approves it.",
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
      "Tap + in the bottom bar. If a menu opens, choose New match.",
      "Enter the opponent and date. Last match's players are already ticked.",
      "Untick anyone who didn't play, then Create match. Repeat last match (in the + menu) also fills in the ground and the costs everyone shared.",
    ],
  },
  {
    id: "captain-cost",
    title: "Add costs and split them",
    steps: [
      "On the match, tap Add cost: ground, balls, food and so on.",
      "Choose who paid it and who shares it: everyone, some players, or one player.",
      "On costs everyone shares, lower someone's share or waive them if needed, with a reason. Waive match fee lets a player off the ground, balls and umpire for the whole match.",
    ],
  },
  {
    id: "captain-finalize",
    title: "Finalize and remind",
    steps: [
      "When every cost is in, slide Slide to Share Dues to the end (on a computer, click it; in the app: tap Finalize and share dues). Now players owe.",
      "Share all dues in your team's WhatsApp group in one tap.",
      "Later, Remind (in the app: Remind unpaid) sends a message listing only who still owes. CricSplit also reminds them by itself.",
    ],
  },
  {
    id: "captain-approve",
    title: "Approve payments",
    steps: [
      "Payments players submit appear on your team's Payments, under Review (in the app: In Review).",
      "Check the money arrived in your UPI app (the UTR helps), then Approve.",
      "Didn't arrive? Mark it Not received. Paid you directly, in cash or by UPI? Record a payment (for UPI you can add the screenshot they sent you). You'll see the details to check before it saves. In the Android app, share a player's screenshot from WhatsApp to CricSplit, and Record a Payment opens with it attached.",
    ],
  },
  {
    id: "captain-team",
    title: "Run your squad",
    steps: [
      "Team profile: add players by mobile number; new players get a WhatsApp invite. A green tick shows they're Verified (logged in). Quicker for a whole squad: post the Team join link in your WhatsApp group, then approve who asks to join.",
      "Pick a treasurer if someone else collects the money. He needs a UPI ID in his Profile first, because players pay him by it.",
      "Switch automatic WhatsApp reminders on or off for your team.",
    ],
  },
];

/** Help: questions and answers (the website's /help and the app's Help screen). */
/**
 * `id`: a link target, e.g. /help#paid-back (the website opens that answer). `picture`: a picture under the answer,
 * `public/guide/<picture>.webp` (made by `e2e/guide/shots.mjs`).
 */
export const FAQS: { q: string; a: string; id?: string; picture?: string }[] = [
  {
    q: "How is a match's cost split?",
    a: "Each cost is shared equally by the players it's for: everyone who played (ground, balls, umpire), some players (food, drinks) or one player. On costs everyone shares, the captain can lower someone's share or let them off, with a reason. Shares are rounded down to the rupee, and the rupees left over go out ₹1 each: the captain first, then the other players in list order. Any paise go to the captain, so the captain never pays less than anyone on a normal share. On a finalized match, tap a cost to see exactly how it was split, or open the whole match as a table (Understand the Split Better): each player's share of each cost, what they paid upfront, and what they owe or are owed.",
    picture: "faq-split-table",
  },
  {
    id: "paid-back",
    q: "The team owes me money. When do I get it?",
    a: "If you paid a cost upfront (say the ground fee or the food) that's more than your share, the team owes you the difference. Your team's collector pays you back: the treasurer, or the captain if there's no treasurer. They collect from the others first, then pay you by UPI or cash and record it, and you'll see it under Payments. Your team page and the match page show how much you're owed and who pays you back.",
  },
  {
    id: "join-link",
    q: "How do I join my team?",
    a: "Your captain adds your mobile number, or shares a join link in your team's WhatsApp group. Open the link, log in with your number and tap Ask to join. You're in once the captain approves, and the bell tells you. If it isn't accepted, you can ask that team again after 7 days. A join link works for 7 days; if yours has stopped working, ask your captain for a new one.",
  },
  {
    id: "start-team",
    q: "I'm a captain. How do I start my team?",
    a: "Open Teams and tap Start a team. For now we're letting teams in a few at a time, so you may see a short request first: your team's name and city, roughly how many players you have, and how you heard about CricSplit. We answer by notification, WhatsApp and email (if you've added one). Approved: open Start a team again and set it up. Not yet: you're on our list, and we'll message you when you can start. Declined: we tell you why. You can have one request open at a time and send up to 3 in 7 days. There's a limit on how many players a team can have: the form shows it. If you need more, email hello@cricsplit.com.",
  },
  {
    id: "whos-playing",
    q: "My captain asked who's playing. What do I do?",
    a: "Open the link from your team's WhatsApp group, or tap the question on your Home or team page, and choose In, Maybe or Out. You can change your answer until the reply-by time; after that, tell your captain, who can still change it. Your captain can also answer for you, and it says so. Your whole team sees the answers. Saying In doesn't mean you owe anything: you pay only for a match you're added to, once it's finalized.",
  },
  {
    id: "ask-whos-playing",
    q: "I'm the captain. How do I ask who's playing?",
    a: "Tap the + in the bottom bar, then Ask who's playing. Enter the opponent, ground, date, start time, how many players you need and when to reply by. Your team gets a notification; share the link in your WhatsApp group too. You can ask about 3 matches at a time. After the match, open the question and tap Create match: everyone who said In is already ticked, so untick anyone who didn't turn up. If you change the details, share the link again, because players aren't told. If the match isn't happening, tap Call off this match and your team is told.",
  },
  {
    q: "When do I owe money?",
    a: "Once the captain or treasurer finalizes the match. Until then it's a draft and nobody owes anything. Your team page shows what you owe for each match.",
  },
  {
    q: "How do I pay?",
    a: "When a match is finalized, CricSplit sends you a QR code on WhatsApp (it's also on your team's Pay screen). Save it, then in any UPI app tap Scan, then the gallery icon, and pick it: the amount fills in by itself. After paying, tap I've paid (or open Pay), choose the app you used, add the screenshot of the payment and submit (no screenshot? enter the 12-digit UTR instead). It shows In Review until the captain or treasurer approves it.",
  },
  {
    q: "Can I share a screenshot straight to CricSplit?",
    a: "Yes, in the Android app. Tap Share on the receipt in your UPI app, or on a screenshot in WhatsApp or your gallery, and pick CricSplit (tap More if you don't see it). Share one JPG or PNG picture at a time. The app fills in the amount and UTR when it can read them, so check both, then submit. Sharing never approves a payment: your captain or treasurer still checks his bank.",
  },
  {
    q: "What if the same payment is used twice?",
    a: "The same screenshot file, or a UTR another player already sent, is refused. If a screenshot only looks the same, or its UTR or CricSplit code belongs to another payment, the captain or treasurer sees a warning with that payment's name, amount and date before he records or approves. It's a warning, not proof: his bank decides.",
  },
  {
    q: "Who sees my payment screenshot?",
    a: "Only you and your team's captain and treasurer. It's deleted 30 days after the payment is approved or marked not received. You can change it up to 3 times while the payment is In Review. In a money dispute you can let the CricSplit admin see it; you're told each time they do. When your captain pays you back by UPI, the screenshot of that payment is also sent to you on WhatsApp.",
  },
  {
    q: "Where do I find the UTR?",
    a: "In your UPI app, open the payment you just made. It's the 12-digit number called UPI reference, UTR or UPI transaction ID.",
  },
  {
    q: "I paid in cash. What do I do?",
    a: "On the Pay screen, tap I've Paid, choose Cash and submit. The captain or treasurer approves it once they have the money.",
  },
  {
    q: "I sent a payment with a mistake. Can I change it?",
    id: "take-back",
    a: "A payment you've sent can't be edited, but while it's In Review you can take it back: under Your payments, tap Take it back. It leaves In Review with no late mark, and your captain is told. If you've paid, send it again with the right amount and details; the new one counts from when you send it. Once it's approved, ask your captain instead.",
  },
  {
    q: "What is Form?",
    a: "A rating from A+ to E for how quickly you clear your dues. Paying within 3 days of a match being finalized counts as on time. Recent matches count most, so you can always improve. A payment marked \"not received\" counts as late.",
  },
  {
    q: "I paid for the latest match, but an older one shows as paid. Why?",
    a: "Payments go to the team, not to one match, so they clear your oldest match first. What you owe in total is always right.",
  },
  {
    q: "The amount is wrong, or I didn't play.",
    a: "Tell your captain. In the first 14 days they can reopen the match, fix it and finalize it again; your Form keeps the original date. After that the match is locked, and the captain adds an extra cost or a refund with a reason instead. Adjustments never affect Form, and a big extra cost waits 48 hours so you can question it.",
  },
  {
    q: "Can I run more than one team?",
    id: "one-team",
    a: "Not for now: one person can be captain or treasurer of only one open team. You can play in as many teams as you like. If you close your team, you can run another one.",
  },
  {
    q: "What does writing off mean?",
    a: "If a player can't or won't pay, the captain can write off what they owe and choose who covers it: one player who played that match, or the whole team, shared equally. The team lets them off, and it doesn't count against their Form.",
  },
  {
    q: "What's the bell at the top?",
    a: "Your notifications: match costs, payments approved or not received, reminders, changes to what you owe, team news and changes to your account. The number shows how many you haven't opened. Tap one to go straight to it, or Mark all read. They're kept for 90 days. WhatsApp messages are only for the important ones: payment approved or not received, reminders, amount changes, account changes and the answer to a request to start a team.",
  },
  {
    q: "Who can see my number and UPI ID?",
    a: "Nobody else sees your full number: it's always masked, even to your captain and the admin. It's used only inside your captain's WhatsApp buttons. UPI IDs are masked too; the full ID goes only into the QR code or the Copy button when someone pays you. Your email is visible only to you.",
  },
  {
    q: "How do I change my number?",
    a: "First add and confirm an email in Profile (Login details). A new email can be used for this 7 days after you confirm it. Then Profile, Mobile number, Change: enter the new number, open the link we email you and press Confirm, then enter the WhatsApp code sent to the new number. You don't need your old SIM. Afterwards we tell your old and new number and your email, you're logged out on other phones, and your old number can't be used on CricSplit for 7 days. You can change it once a week.",
  },
  {
    q: "How do I change my email or UPI ID?",
    a: "Both are on your Profile. Changing either needs a WhatsApp code first, so nobody who borrows your phone can redirect your account or your team's money. A new email also needs its link tapped (when you replace one, a link goes to the old and the new address). After a UPI ID change, if you collect for a team, your teammates see a note to check with you before paying for 48 hours.",
  },
  {
    q: "Someone changed my number, email or UPI ID. What do I do?",
    a: "Email hello@cricsplit.com straight away. You'll have had a WhatsApp message or email about the change. Within 7 days the admin can check it's really you and put your number or email back, which logs out everyone else.",
  },
  {
    q: "How do I delete my account?",
    a: "On Profile, tap the three dots, then Delete Account. It needs a fresh WhatsApp code; if you still owe money, it finishes once that's settled. Your number starts fresh if it's used again, unless a team gave up on money you owed in the last 12 months: then that record comes back with it.",
  },
];

/**
 * Help's "Contact" (/help#contact, linked from the website's footer): where to go for what, so an email to CricSplit is the last
 * stop and not the first. Links as in shared/legal.ts (`inline`).
 */
export const CONTACT: { when: string; what: string }[] = [
  {
    when: "A payment or an amount is wrong",
    what: "Ask your captain first: they can check it and fix it. Still not settled? Open the payment or the match in CricSplit and tap **Report a Problem**.",
  },
  {
    when: "You want to start a team",
    what: "Send a short request: [Request a Team](/teams/new). We're letting teams in a few at a time, and we'll message you.",
  },
  {
    when: "You can't log in, or someone changed your details",
    what: "Email [hello@cricsplit.com](mailto:hello@cricsplit.com) straight away with your name and your team's name. Never send anyone a login code or a PIN, not even us.",
  },
  {
    when: "Anything else",
    what: "Email [hello@cricsplit.com](mailto:hello@cricsplit.com). We reply within 7 days.",
  },
];
