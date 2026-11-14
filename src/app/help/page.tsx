import type { Metadata } from "next";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

export const metadata: Metadata = { title: "FAQs" };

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
    a: "Tell your captain. They can reopen the match, fix it and finalize it again. Your Form keeps the original date, so you aren't marked late for the fix.",
  },
  {
    q: "What does writing off mean?",
    a: "If a player can't or won't pay, the captain can write off what they owe and choose who covers it: one player who played that match, or the whole team, shared equally. Forgive means the team lets them off, and it doesn't count against their Form. Give up means they wouldn't pay: it counts as unpaid on their Form, and their number can't rejoin CricSplit for 6 months unless they settle it.",
  },
  {
    q: "Who can see my number and UPI ID?",
    a: "Your captain and treasurer can see your number, to send you reminders. Teammates can't. UPI IDs are always shown masked, even to the captain and the admin; the full ID only goes into the payment link. Your email is visible only to you.",
  },
  {
    q: "How do I change my number or delete my account?",
    a: "Both are on your Profile. Changing your number needs a WhatsApp code sent to the new number. Deleting your account needs a fresh WhatsApp code; if you still owe money, it finishes once that's settled. If you sign up again with the same number within 12 months, your past matches and Form come back.",
  },
];

export default function HelpPage() {
  return (
    <>
      <TopBar back="/profile" title="FAQs" />
      <main className={ui.page}>
        <h1 className={`${ui.h1} mb-5`}>Questions and answers</h1>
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
      </main>
    </>
  );
}
