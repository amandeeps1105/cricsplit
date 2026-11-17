import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

export const metadata: Metadata = { title: "Privacy notice" };

const sections: { title: string; body: React.ReactNode }[] = [
  {
    title: "Who it's for",
    body: <p>{APP.name} is for people aged 18 and over. We don&apos;t knowingly keep data about anyone younger.</p>,
  },
  {
    title: "What we store",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Your name, and a photo if you add one.</li>
        <li>Your mobile number, to log you in with a WhatsApp code and so captains can add you to teams.</li>
        <li>Your UPI ID, if you add it, so teammates can pay you. It's stored encrypted.</li>
        <li>The matches you play, your share of each, and your payments, to work out who owes what.</li>
        <li>Your Form (A+ to E), worked out from how quickly you pay.</li>
      </ul>
    ),
  },
  {
    title: "What we don't store",
    body: (
      <p>
        No bank account or card details, address, date of birth, contacts or location. Money never passes through{" "}
        {APP.name}: you pay your treasurer directly by UPI or cash.
      </p>
    ),
  },
  {
    title: "Who can see what",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Your teammates</strong> see your name, photo, role and Form. They don't see your phone number or what
          you owe.
        </li>
        <li>
          <strong>Captains and treasurers</strong> of teams you play for, now or in the past, see your payment history
          across your teams.
        </li>
        <li>
          <strong>Phone numbers and UPI IDs are always shown masked</strong> (like +91 ••••• •3210 and ra••••@okaxis),
          to everyone except you, including the {APP.name} admin. Your number is used only inside your captain&apos;s
          WhatsApp reminder button, and your UPI ID only inside a payment link when someone pays you.
        </li>
        <li>
          <strong>Other {APP.name} players</strong> can look up your public card: name, photo and Form only.
        </li>
        <li>
          <strong>Nobody</strong> can download a list of players.
        </li>
      </ul>
    ),
  },
  {
    title: "Added by your captain",
    body: (
      <p>
        A captain can add you with your name and number before you sign up, so your matches are recorded. When you log
        in with that number, the profile becomes yours. If the details are wrong, or you'd rather not be added, contact
        your captain or email us.
      </p>
    ),
  },
  {
    title: "How it's protected",
    body: (
      <p>
        Data is encrypted in transit and at rest, and access rules are enforced by the database itself, not just the
        app. Every change to matches and payments is recorded with who made it. We use WhatsApp only to send your login
        code.
      </p>
    ),
  },
  {
    title: "Your rights",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>See your data on your dashboard, and correct your name and UPI ID at any time.</li>
        <li>
          Delete your account. If you owe nothing, your personal details are erased straight away. If you still owe a
          team money, deletion completes once that's settled or your captain writes it off. Past match amounts stay,
          without your name, so team totals still add up.
        </li>
        <li>
          After you delete your account, we keep a scrambled fingerprint of your mobile number for 12 months, so a
          payment record can't be wiped by deleting and signing up again. It can't be turned back into your number,
          and nothing else about you is kept with it. If you sign up again with the same number within those 12
          months, your past matches and Form come back. If a team gave up on money you owed, that number can't
          rejoin for 6 months, unless you settle it with the team. After 12 months the fingerprint is deleted.
        </li>
        <li>
          Questions or complaints:{" "}
          <a className={`${ui.link} normal-case`} href={`mailto:${APP.supportEmail}`}>
            {APP.supportEmail}
          </a>
          . We reply within 7 days.
        </li>
      </ul>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <>
    <TopBar backTo="/" title="Privacy notice" />
    <main className={ui.page}>
      <div className="space-y-6">
        <Brand />
        <div className="space-y-1">
          <h1 className={ui.h1}>Privacy notice</h1>
          <p className={ui.hint}>
            In plain words: what {APP.name} keeps about you, and why. Last updated 8 November 2026. See also our{" "}
            <Link href="/terms" className={ui.link}>Terms of Service</Link>.
          </p>
        </div>
        {sections.map((s) => (
          <section key={s.title} className="space-y-2 text-[15px] leading-relaxed">
            <h2 className="text-lg font-semibold">{s.title}</h2>
            {s.body}
          </section>
        ))}
      </div>
    </main>
    </>
  );
}
