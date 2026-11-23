import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { CAPTAIN_GUIDE, PLAYER_GUIDE, type GuideTopic } from "@/lib/guide";

export const metadata: Metadata = { title: "Help" };

const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: "How is a match's cost split?",
    a: "Each cost is shared equally by the players it's for, usually everyone who played. The captain can lower someone's share or let them off for a match, and any leftover rupee from rounding goes to the captain.",
  },
  {
    q: "When do I owe money?",
    a: "Once the captain or treasurer finalizes the match. Until then it's a draft and nobody owes anything. Your team page shows what you owe for each match.",
  },
  {
    q: "How do I pay?",
    a: "Open your team and tap Pay. Pick your UPI app (Google Pay, PhonePe, Paytm, CRED or BHIM) and it opens with the amount filled in. After paying, come back, choose the app you used, enter the 12-digit UTR and submit. It shows In Review until the captain or treasurer approves it.",
  },
  {
    q: "Where do I find the UTR?",
    a: "In your UPI app, open the payment you just made. It's the 12-digit number called UPI reference, UTR or UPI transaction ID.",
  },
  {
    q: "I paid in cash. What do I do?",
    a: "On the Pay screen, choose Cash and submit. The captain or treasurer approves it once they have the money.",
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
    a: "Tell your captain. In the first 14 days they can reopen the match, fix it and finalize it again; your Form keeps the original date. After that the match is archived, and the captain adds an extra cost or a refund with a reason instead. Adjustments never affect Form, and a big extra cost waits 48 hours so you can question it.",
  },
  {
    q: "What does writing off mean?",
    a: "If a player can't or won't pay, the captain can write off what they owe and choose who covers it: one player who played that match, or the whole team, shared equally. Forgive means the team lets them off, and it doesn't count against their Form. Give up means they wouldn't pay: it counts as unpaid on their Form, and their number can't rejoin CricSplit for 6 months unless they settle it.",
  },
  {
    q: "What's the bell at the top?",
    a: "Your notifications: match costs, payments approved or not received, reminders, changes to what you owe, team news and changes to your account. The number shows how many you haven't opened. Tap one to go straight to it, or Mark all read. They're kept for 90 days. WhatsApp messages are only for the important ones: payment approved or not received, reminders, amount changes and account changes.",
  },
  {
    q: "Who can see my number and UPI ID?",
    a: "Your captain and treasurer can see your number, to send you reminders. Teammates can't. UPI IDs are always shown masked, even to the captain and the admin; the full ID only goes into the payment link. Your email is visible only to you.",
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
    a: "Profile, Delete account. It needs a fresh WhatsApp code; if you still owe money, it finishes once that's settled. Your number starts fresh if it's used again, unless a team gave up on money you owed in the last 12 months: then that record comes back with it.",
  },
];

function Topics({ topics }: { topics: GuideTopic[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {topics.map((t) => (
        <article key={t.id} id={t.id} className={`${ui.card} overflow-hidden`}>
          <div className="border-b border-line bg-wash px-4 pt-4">
            {/* Taken automatically from the test copy with made-up players. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/guide/${t.id}.webp`} alt="" loading="lazy" width={380} height={300}
              className="mx-auto h-auto w-full max-w-[19rem] rounded-t-xl border border-b-0 border-line shadow-sm" />
          </div>
          <div className="p-4">
            <h3 className="font-display text-lg font-semibold">{t.title}</h3>
            <ol className="mt-2 space-y-1.5 text-sm">
              {t.steps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="numerals grid h-5 w-5 shrink-0 place-items-center rounded-full bg-turf text-xs font-bold text-pitch">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function HelpPage() {
  return (
    <>
      <TopBar back="/profile" title="Help" />
      <main className={`${ui.page} sm:max-w-3xl`}>
        <h1 className={ui.h1}>How CricSplit works</h1>
        <nav aria-label="Help sections" className="mt-4 flex flex-wrap gap-2">
          <a href="#players" className={ui.buttonSmall}>For players</a>
          <a href="#captains" className={ui.buttonSmall}>For captains &amp; treasurers</a>
          <a href="#faqs" className={ui.buttonSmall}>FAQs</a>
        </nav>

        <h2 id="players" className={`${ui.h2} mb-3 mt-7 scroll-mt-20`}>For players</h2>
        <Topics topics={PLAYER_GUIDE} />

        <h2 id="captains" className={`${ui.h2} mb-3 mt-8 scroll-mt-20`}>For captains &amp; treasurers</h2>
        <Topics topics={CAPTAIN_GUIDE} />

        <h2 id="faqs" className={`${ui.h2} mb-3 mt-8 scroll-mt-20`}>Questions and answers</h2>
        <div className={`${ui.card} divide-y divide-line`}>
          {FAQS.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3.5 font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}
                <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden className="mt-1 shrink-0 text-muted transition group-open:rotate-180">
                  <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <p className="px-4 pb-4 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
        <p className={`${ui.hint} mt-5 text-center`}>
          Still stuck? Email <a href={`mailto:${APP.supportEmail}`} className={`${ui.link} normal-case`}>{APP.supportEmail}</a>
        </p>
        <p className={`${ui.hint} mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1`}>
          <Link href="/terms" className={ui.link}>Terms of Service</Link>
          <Link href="/privacy" className={ui.link}>Privacy notice</Link>
          <Link href="/licences" className={ui.link}>Open-source licences</Link>
        </p>
      </main>
    </>
  );
}
