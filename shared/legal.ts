/**
 * The Privacy notice and the Terms of Service: one text for the website's /privacy and /terms
 * and the app's screens, so they can never say different things. Plain sentences with two
 * marks only: **bold**, and [label](link) where the link is mailto:… or a page (/terms).
 * Change the date when the wording changes.
 */
export type LegalBlock = { p: string } | { ul: string[] };
export interface LegalSection { title: string; blocks: LegalBlock[] }
export interface LegalDoc { title: string; updated: string; intro: string; sections: LegalSection[] }

export type Inline = { text: string; bold?: boolean; href?: string };

/** "Hello **you**, see [the terms](/terms)" → plain, bold and link pieces, in order. */
export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2], href: m[3] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export const PRIVACY: LegalDoc = {
  title: "Privacy notice",
  updated: "2 January 2027",
  intro: "In plain words: what CricSplit keeps about you, and why.",
  sections: [
   {
    "title": "Who we are",
    "blocks": [
     {
      "p": "CricSplit is run by Amandeep Singh, trading as CricSplit (an MSME registered under Udyam), in New Delhi, India. He decides how your data is used and is responsible for it. Contact: [hello@cricsplit.com](mailto:hello@cricsplit.com)."
     }
    ]
   },
   {
    "title": "Who it's for",
    "blocks": [
     {
      "p": "CricSplit is intended only for individuals aged 18 years or older. By creating an account, you confirm that you are at least 18 years of age. We do not knowingly collect or retain personal data relating to anyone under 18. If we become aware that an account belongs to someone under 18, we will close it and delete the associated personal data, except where we are required to retain it."
     }
    ]
   },
   {
    "title": "What we store, and why",
    "blocks": [
     {
      "ul": [
       "**Your name, and a photo if you add one**, so your team knows who's who.",
       "**Your mobile number**, to log you in with a WhatsApp code, so captains can add you to teams, and to send you the messages listed below.",
       "**Your email, if you sign in with Google or add one in Profile**, as another way to log in. Only you can see it.",
       "**Your UPI ID, if you add it**, so teammates can pay you. It's stored encrypted.",
       "**Your playing role** (batter, bowler and so on), if you choose one.",
       "**The matches you play, your share of each, and your payments** (with the UPI reference you enter), to work out who owes what.",
       "**Your answer when your captain asks who's playing** (In, Out or Maybe, and whether you or your captain gave it), so your team can plan the match. An answer never changes what you owe.",
       "**Your request to start a team, if you send one**: the team's name and city, roughly how many players you have, how you heard about CricSplit, and our answer with the reason. It's only so we can decide; only the admin sees it.",
       "**A screenshot of a UPI payment, if you or your captain or treasurer add one**, as proof of the payment. Only you and your team's captain and treasurer can see it. It's deleted 30 days after the payment is approved or marked not received. To notice when one payment is used twice, we compare it with your team's other payment screenshots: for that we keep a tiny grey copy, too small to read, and, when the Android app could read it, the CricSplit code in the picture. Both are deleted with the screenshot. A likely match is only ever a warning to your captain or treasurer, with the other payment's name, amount and date.",
       "**Your first name and the first letter of your last name in the payment note** of your QR code, next to your CricSplit code, so your captain or treasurer can recognise your payment. Your UPI app and both banks see that note, like any payment note.",
       "**Your Form (A+ to E) and on-time streak**, worked out from how quickly you pay.",
       "**A record of every change** to matches and payments, with who made it, so mistakes and disputes can be sorted out.",
       "**Warnings, holds and bans**, if CricSplit ever gives your account one: what was decided, the reason, who decided and when, so every decision is fair and can be appealed.",
       "**Reports and disputes you raise** (Report a problem): what it's about, the reason, your note and the outcome. Only CricSplit sees a report about a player; a money dispute is also shown to your team's captain and treasurer, with your name."
      ]
     }
    ]
   },
   {
    "title": "Your profile photo",
    "blocks": [
     {
      "p": "If you add a profile photo, you confirm that:"
     },
     {
      "ul": [
       "the photo is of you, and you have the right to use it;",
       "you are not using it to impersonate, or to falsely represent yourself as, any other person."
      ]
     },
     {
      "p": "Your photo is shown to your teammates and on your public player card so that others can recognise you. If we find, or receive a report, that a profile photo belongs to someone else or is being used to impersonate another person, we may remove the photo and suspend or permanently ban the account, in line with our [Terms of Service](/terms). We keep a record of any such action, including the reason for it, as described in \"How long we keep it\"."
     }
    ]
   },
   {
    "title": "If an account breaks the rules",
    "blocks": [
     {
      "p": "Only CricSplit's admin decides, never a captain, and always with a reason. Every decision is emailed to the player (and shown in the app, except a ban):"
     },
     {
      "ul": [
       "**A warning**: nothing else changes. It stays on the record for 12 months.",
       "**A hold for 14 days**: the player can still log in, see their teams and pay what they owe, but can't create or change anything else. It ends by itself. If the player is a captain, the team's treasurer takes over as captain.",
       "**A ban**: every login ends, the account can't log in again, and its number can't be used for a new account while the ban lasts. Money owed to a team still stands, and match records stay so team totals still add up.",
       "**Appeals**: email [hello@cricsplit.com](mailto:hello@cricsplit.com). We read every appeal, and a hold or ban can be lifted early."
      ]
     }
    ]
   },
   {
    "title": "What we don't store",
    "blocks": [
     {
      "p": "No bank account or card details, address, date of birth, contacts or location. Money never passes through CricSplit: you pay your treasurer or captain directly, by UPI or cash. When you crop a photo, it's redrawn on your phone, which removes hidden details such as where it was taken; payment screenshots are redrawn the same way on our server."
     }
    ]
   },
   {
    "title": "Why we're allowed to use it",
    "blocks": [
     {
      "ul": [
       "**Your consent**, which you give when you sign up and accept these terms. You can withdraw it at any time by deleting your account.",
       "**If your captain added you before you signed up**, he gave us your name and number so the team's costs could be recorded. If you'd rather not be on CricSplit, tell your captain or email [us](mailto:hello@cricsplit.com), and we'll remove you.",
       "**Keeping money records accurate**: amounts owed and paid stay on the team's books, even after someone leaves, so every team's totals still add up."
      ]
     }
    ]
   },
   {
    "title": "Notifications in the app",
    "blocks": [
     {
      "p": "The bell at the top of the app lists what happened in your teams: match costs, payments, reminders, changes to what you owe, team news and changes to your account. Only you can see your notifications. Each one keeps a short line of text (team, match, amount, reason), when it happened and whether you've opened it. Never your number, UPI ID or other players' totals."
     },
     {
      "p": "We keep them for 90 days, and delete them when you delete your account. WhatsApp is only for the important ones, below."
     },
     {
      "p": "**Pop-ups on your phone (the Android app):** if you allow them, each bell item also pops up on your phone. For that we keep your phone's push address (a code from Expo, not your number) until you log out on that phone, at most 5 phones. A pop-up carries the same short text as the bell item. In Profile you can switch off Payments, Matches and dues, Team or CricSplit pop-ups; account safety ones always come. What shows on your lock screen follows your phone's own setting."
     }
    ]
   },
   {
    "title": "Sharing a screenshot into the Android app",
    "blocks": [
     {
      "p": "In the Android app you can share a payment screenshot to CricSplit from another app, such as your UPI app or WhatsApp. It stays on your phone until you tap Submit or Record payment. If you remove it or leave the screen, the app deletes its copy and nothing is kept. Once sent, it's treated like any other payment screenshot."
     },
     {
      "p": "**Reading the amount and UTR (Google ML Kit):** to fill in the amount and the UTR for you, the app reads the words in the picture with Google's ML Kit, a text reader made by Google that is built into the app. The reading happens on your phone. **The picture and the words in it are not sent to Google**, and CricSplit doesn't keep the words, except the CricSplit code from the payment note (like CS-7A2F9C), which is sent along with the picture. What was read is only a suggestion, which you can change. It never approves a payment."
     },
     {
      "p": "**What Google receives:** when the reader is used, ML Kit sends Google technical information about your phone and how the reader worked. Google says this is:"
     },
     {
      "ul": [
       "your phone's maker, model, Android version and the hardware it has for this kind of work;",
       "the app's name and version;",
       "an identifier for this installation of the app, which Google says isn't meant to identify you or your phone;",
       "how the reader performed: how long it took, its settings and version, the picture's format and size (not the picture), what it did (such as starting or reading) and any error codes."
      ]
     },
     {
      "p": "Google uses it to measure, fix and improve ML Kit and to detect misuse. It's encrypted on the way, and Google says ML Kit doesn't pass it to third parties. CricSplit doesn't receive it. ML Kit may also contact Google for fixes and updates. Google explains it in [ML Kit's data disclosure](https://developers.google.com/ml-kit/android-data-disclosure) and its [privacy policy](https://policies.google.com/privacy)."
     },
     {
      "p": "**If you'd rather not use it:** don't share the screenshot into the app. Open Pay in CricSplit and pick it from your gallery, or type the UTR. The reader isn't used there, or anywhere else in CricSplit."
     }
    ]
   },
   {
    "title": "WhatsApp messages",
    "blocks": [
     {
      "p": "We send WhatsApp messages from +91 92057 01105 only about your teams and your money:"
     },
     {
      "ul": [
       "your login code;",
       "an invite when a captain adds you to a team;",
       "when a match is finalized: your share and the QR code to pay it, or what the team owes you;",
       "when a payment you made is approved;",
       "when your captain or treasurer records a payment you made, or pays you back (by UPI, with the screenshot of that payment);",
       "when a payment you made is marked as not received, or the money never arrived, with the reason given;",
       "reminders when you owe for a finished match (a captain can switch these off for the team);",
       "when an extra cost or refund changes what you owe;",
       "the answer when you ask to start a team;",
       "when your login number, email or UPI ID is changed, so you can stop it if it wasn't you (to the old and the new number)."
      ]
     },
     {
      "p": "If a captain added you and you haven't logged in yet, you get only the team invite. Reminders and other messages start once you've logged in and accepted our terms."
     },
     {
      "p": "We never send advertising, and we never share your number with anyone for marketing. We keep a record that a message was sent (not its words) for 12 months."
     }
    ]
   },
   {
    "title": "Keeping your account safe",
    "blocks": [
     {
      "p": "A change to how you log in or get paid is confirmed in two ways, so someone who only has your unlocked phone, or only your email, can't take your account or redirect team money:"
     },
     {
      "ul": [
       "Changing your **UPI ID** needs a WhatsApp code. For 48 hours afterwards, if you collect for a team, your teammates are told to check with you before paying.",
       "Adding or changing your **email** needs a WhatsApp code too. A newly added email can be used to change your number 7 days after you confirm it.",
       "Changing your **login number** needs a link sent to that email, and a WhatsApp code to the new number."
      ]
     },
     {
      "p": "After a number or email change we tell your old and new number and email (WhatsApp and email), log you out on your other phones, and your old number can't be used on CricSplit for 7 days. Each can be changed once a week. If it wasn't you, email [us](mailto:hello@cricsplit.com): within 7 days the admin can check with you and put it back."
     },
     {
      "p": "For this we keep: when your email was confirmed; for 7 days, your previous and new number or email (encrypted, so a change can be undone) and a scrambled fingerprint of your old number (to hold it); and for 30 days, a record that a change was asked for (with only a scrambled code, never the link itself)."
     }
    ]
   },
   {
    "title": "Who can see what",
    "blocks": [
     {
      "ul": [
       "**Your teammates** see your name, photo, role and Form. They don't see your phone number, your total dues or your payment history.",
       "**Your team's current players** see your answer when your captain asks who's playing, with your name and photo.",
       "**Everyone who played a match** sees how that match was split: each player's share, any reduced fee or waiver, and whether each player has paid his share of that match (Paid, In Review, Part paid or Not paid). This keeps every split open and fair.",
       "**Captains and treasurers** of teams you play for, now or in the past, see your payment history across your teams.",
       "**Phone numbers and UPI IDs are always shown masked** (like +91 ••••• •3210 and ra••••@okaxis), to everyone except you, including the CricSplit admin. Your number is used only inside your captain's WhatsApp reminder button, and your UPI ID only inside the QR code, or the Copy button, when someone pays you.",
       "**Other CricSplit players** can look up your public card: name, photo and Form only.",
       "**The admin** (Amandeep Singh) can see players, teams and matches, and when each player last opened CricSplit, to fix problems, always with numbers and UPI IDs masked. Every admin change is recorded.",
       "**A payment screenshot** is seen only by you and your team's captain and treasurer. The admin can open it only in a money dispute where you or your captain ticked \"Let the CricSplit admin see the payment screenshot\", only while that dispute is open, and you and the captain are told each time. When your captain or treasurer pays you back by UPI, the screenshot of that payment is also sent to you on WhatsApp.",
       "**Nobody** can download a list of players. We never sell your data."
      ]
     }
    ]
   },
   {
    "title": "Companies that help run CricSplit",
    "blocks": [
     {
      "p": "We use a few trusted service providers, only to run CricSplit and under contracts that protect your data:"
     },
     {
      "ul": [
       "**Database and hosting providers**: store your data and run the app, in India.",
       "**WhatsApp (Meta)**: delivers login codes and the messages above.",
       "**Expo and Google (Firebase)**: deliver the app's pop-ups to your phone, if you allow them.",
       "**Google**: only if you choose to sign in with Google.",
       "**Google (ML Kit)**: reads the amount and UTR on your phone when you share a screenshot into the Android app. Google receives technical information about your phone and the reader, never the picture or its words (see \"Sharing a screenshot into the Android app\").",
       "**A login security check (Cloudflare)**: checks that a person, not a bot, is asking for a login code.",
       "**Email providers**: send the links that confirm your email address or a new number, the account-safety notices above and the answer to a request to start a team, and hold the emails you send us.",
       "**An error-reporting service**: tells us when something breaks, with names, numbers and other personal details removed first.",
       "**A backup storage service**: keeps an encrypted nightly backup of the database for 30 days. Our code-hosting service makes and encrypts each backup, but doesn't keep it."
      ]
     },
     {
      "p": "Some of them may handle data outside India, as Indian law allows. Email [us](mailto:hello@cricsplit.com) for the full list."
     }
    ]
   },
   {
    "title": "Cookies and your phone",
    "blocks": [
     {
      "p": "We use one login cookie to keep you signed in, and your phone remembers a few settings (light or dark look, the UPI app you last paid with, whether amounts are hidden, which announcements you've read, whether you've seen the intro). No advertising or tracking cookies, and no analytics that follow you around the web."
     }
    ]
   },
   {
    "title": "How long we keep it",
    "blocks": [
     {
      "ul": [
       "Your account: until you delete it.",
       "After you delete it: your name, number, email, UPI ID and photo are erased. Past match amounts stay without your name, so team totals still add up.",
       "A scrambled fingerprint of your number: 12 months after deletion, so a payment record can't be wiped by deleting and signing up again. It can't be turned back into your number. If a team gave up on money you owed and that number is used on CricSplit again within those 12 months, your past matches, Form and that debt come back, and the number can't do anything for 6 months unless you settle it with the team. Otherwise the number starts fresh (numbers get passed on to new people); if it's you and you'd like your history back, email [us](mailto:hello@cricsplit.com) and we'll restore it.",
       "After you delete your account, the same number can't sign up again for 30 days, and one number can be deleted at most twice in 12 months. For that we keep the dates of deletions, with the number's fingerprint only, for 12 months.",
       "Your logins (app or browser, the kind of device, when): while each login lasts. You can see them, and log out everywhere, in Profile.",
       "After changing your number or email: your previous and new details, 7 days (for an undo); the hold on your old number, 7 days.",
       "Warnings, holds and bans, with their reasons: 12 months, or for as long as a ban lasts.",
       "Reports and disputes: until they're closed, then 12 months.",
       "Payment screenshots: 30 days after the payment is approved, recorded or marked not received (longer only while a dispute about it is open); a replaced one at once; all of yours within a day of deleting your account. They aren't in the backups. A pay-back screenshot sent to you on WhatsApp stays in your WhatsApp until you delete it.",
       "Answers about who's playing: 30 days after the match date, or until you delete your account.",
       "A request to start a team: until we answer it and, if you're approved, you start the team; then 90 days. Or until you delete your account.",
       "Notifications in the app: 90 days.",
       "WhatsApp and email message records: 12 months.",
       "Backups: 30 days.",
       "Team records (matches, payments, the change log): as long as the team exists."
      ]
     }
    ]
   },
   {
    "title": "How it's protected",
    "blocks": [
     {
      "p": "Data is encrypted in transit and at rest, UPI IDs are encrypted separately, and access rules are enforced by the database itself, not just the app. Admin pages need a fresh WhatsApp code. If your data is ever exposed, we'll tell you on WhatsApp or by email, say what happened and what to do, and report it to the Data Protection Board of India as the law requires."
     }
    ]
   },
   {
    "title": "Your rights",
    "blocks": [
     {
      "ul": [
       "See your data on your Home and Profile, and correct your name, photo and UPI ID at any time.",
       "Ask us for a summary of the data we hold about you and who it's shared with.",
       "Delete your account from Profile. If you owe nothing, your details are erased straight away. If you still owe a team money, deletion completes once that's settled or your captain writes it off.",
       "Name someone who can use these rights for you if you're unable to.",
       "Complain. Our grievance officer is Amandeep Singh: [hello@cricsplit.com](mailto:hello@cricsplit.com). We reply within 7 days. If you're not happy with our answer, you can complain to the Data Protection Board of India."
      ]
     }
    ]
   },
   {
    "title": "Changes to this notice",
    "blocks": [
     {
      "p": "If we change how we use your data, we'll update this page and announce important changes in the app first."
     }
    ]
   }
  ],
};
/** Shown under "Who can see what" only while the admin lets captains and treasurers see "Last seen" (section Q). */
export const LAST_SEEN_LINE = "**Your team's captain and treasurer** can see when you last opened CricSplit.";

/** The Privacy notice as it stands now: with the Last seen line while that switch is on. */
export function privacyNow(lastSeenShared: boolean): LegalDoc {
  if (!lastSeenShared) return PRIVACY;
  return {
    ...PRIVACY,
    sections: PRIVACY.sections.map((s) => s.title !== "Who can see what" ? s : {
      ...s,
      blocks: s.blocks.map((b) => {
        if (!("ul" in b)) return b;
        const at = b.ul.findIndex((t) => t.startsWith("**Captains and treasurers**"));
        return { ul: [...b.ul.slice(0, at + 1), LAST_SEEN_LINE, ...b.ul.slice(at + 1)] };
      }),
    }),
  };
}


export const TERMS: LegalDoc = {
  title: "Terms of Service",
  updated: "27 November 2026",
  intro: "The rules for using CricSplit, in plain words.",
  sections: [
   {
    "title": "Who we are",
    "blocks": [
     {
      "p": "CricSplit (cricsplit.com) is run by Amandeep Singh, trading as CricSplit (an MSME registered under Udyam), in New Delhi, India. \"We\" and \"us\" in these terms means Amandeep Singh. You can reach us at [hello@cricsplit.com](mailto:hello@cricsplit.com)."
     }
    ]
   },
   {
    "title": "What CricSplit does",
    "blocks": [
     {
      "p": "CricSplit helps cricket teams record match costs, split them between players, and keep track of who has paid. It's a record-keeping tool. Money never passes through CricSplit: you pay your treasurer or captain directly, by UPI or cash. We aren't a bank, a payment service or a wallet, and we never hold anyone's money."
     }
    ]
   },
   {
    "title": "Who can use it",
    "blocks": [
     {
      "ul": [
       "You must be at least 18 years old.",
       "You need a mobile number that you own and can receive WhatsApp messages on.",
       "One account per person. Don't sign up for someone else or use someone else's number.",
       "If you add a profile photo, it must be of you and yours to use. Don't use a photo or a name to impersonate anyone else."
      ]
     }
    ]
   },
   {
    "title": "Your account",
    "blocks": [
     {
      "ul": [
       "Keep your phone and your login codes to yourself. You are responsible for what happens on your account.",
       "Tell us straight away if you think someone else has got into your account.",
       "Keep your name and UPI ID correct, so teammates pay the right person."
      ]
     }
    ]
   },
   {
    "title": "Captains and treasurers",
    "blocks": [
     {
      "ul": [
       "Only add players who have agreed to be added, with their real name and their own number. Tell them that you use CricSplit for the team's money.",
       "Record costs, payments and refunds honestly and accurately. Every change is recorded with who made it, and players can see their own share of each match.",
       "Money you collect for the team is the team's. Look after it and hand it over when you stop collecting."
      ]
     }
    ]
   },
   {
    "title": "Money between players",
    "blocks": [
     {
      "p": "What a player owes is an agreement between that player and their team, not with us. CricSplit shows the amounts that the captain and treasurer record. If you think an amount is wrong, talk to your captain first; you can also question an extra cost, or raise a dispute with Report a problem, in the app, or email us. We can help sort out mistakes in the records, but we can't make anyone pay, and we aren't responsible for money paid to the wrong person, a payment app that fails, or a debt someone doesn't pay."
     }
    ]
   },
   {
    "title": "Fair use",
    "blocks": [
     {
      "p": "Please don't:"
     },
     {
      "ul": [
       "add fake players, fake costs or fake payments, make false reports, or use CricSplit to cheat or harass anyone;",
       "try to see other people's data, get around the app's rules, or break or overload it;",
       "copy lists of players or their details out of CricSplit;",
       "use CricSplit for anything unlawful."
      ]
     }
    ]
   },
   {
    "title": "Your Form",
    "blocks": [
     {
      "p": "Your Form (A+ to E) is worked out automatically from how quickly you pay your teams. It's a guide for your teams only, not a credit score, and it isn't shared outside CricSplit."
     }
    ]
   },
   {
    "title": "Your data",
    "blocks": [
     {
      "p": "How we collect, use and protect your details is explained in our [privacy notice](/privacy). You can delete your account from your Profile at any time."
     }
    ]
   },
   {
    "title": "If we limit or close an account",
    "blocks": [
     {
      "p": "If someone breaks these terms, CricSplit's admin may give their account a warning, put it on hold for 14 days (they can still see their teams and pay what they owe, nothing else), or ban it (it can't log in, and its number can't be used for a new account). Each decision comes with the reason, by email. A captain can't do this, only the admin. To appeal, email [hello@cricsplit.com](mailto:hello@cricsplit.com); a hold or ban can be lifted early. A hold or ban doesn't cancel money owed to a team, and match records stay so team totals still add up."
     }
    ]
   },
   {
    "title": "The app itself",
    "blocks": [
     {
      "ul": [
       "CricSplit is free and provided \"as is\". We work hard to keep it accurate and running, but we can't promise it will always be available or free of mistakes. Check important amounts with your team.",
       "We may change, add or remove features, or stop the service. If we stop, we'll give notice so teams can settle up.",
       "As far as the law allows, we aren't liable for indirect losses, or for losses caused by other people, by payment apps or by things outside our control. Nothing in these terms takes away rights you have by law.",
       "The CricSplit name, logo and app belong to Amandeep Singh. The names, photos and records you add stay yours. The open-source parts we use are listed on our [Open-source licences](/licences) page."
      ]
     }
    ]
   },
   {
    "title": "Changes to these terms",
    "blocks": [
     {
      "p": "We may update these terms. The date at the top shows the latest version. For an important change we'll announce it in the app first. If you keep using CricSplit after a change, you accept the new terms; if you don't agree, you can delete your account."
     }
    ]
   },
   {
    "title": "Law and disputes",
    "blocks": [
     {
      "p": "These terms are governed by the laws of India. If something goes wrong, email us first and we'll try to sort it out within 30 days. Any dispute that can't be settled that way will be decided by the courts in New Delhi."
     }
    ]
   },
   {
    "title": "Contact",
    "blocks": [
     {
      "p": "Questions or complaints: [hello@cricsplit.com](mailto:hello@cricsplit.com). We reply within 7 days."
     }
    ]
   }
  ],
};
