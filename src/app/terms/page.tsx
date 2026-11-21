import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

export const metadata: Metadata = { title: "Terms of Service" };

const OWNER = "Amandeep Singh";
const UPDATED = "21 November 2026";

const sections: { title: string; body: React.ReactNode }[] = [
  {
    title: "Who we are",
    body: (
      <p>
        {APP.name} ({APP.domain}) is run by {OWNER}, trading as {APP.name} (an MSME registered under Udyam), in New Delhi, India. &quot;We&quot; and
        &quot;us&quot; in these terms means {OWNER}. You can reach us at{" "}
        <a className={`${ui.link} normal-case`} href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a>.
      </p>
    ),
  },
  {
    title: "What CricSplit does",
    body: (
      <p>
        {APP.name} helps cricket teams record match costs, split them between players, and keep track of who has
        paid. It&apos;s a record-keeping tool. Money never passes through {APP.name}: you pay your treasurer or captain
        directly, by UPI or cash. We aren&apos;t a bank, a payment service or a wallet, and we never hold anyone&apos;s
        money.
      </p>
    ),
  },
  {
    title: "Who can use it",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>You must be at least 18 years old.</li>
        <li>You need a mobile number that you own and can receive WhatsApp messages on.</li>
        <li>One account per person. Don&apos;t sign up for someone else or use someone else&apos;s number.</li>
      </ul>
    ),
  },
  {
    title: "Your account",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Keep your phone and your login codes to yourself. You are responsible for what happens on your account.</li>
        <li>Tell us straight away if you think someone else has got into your account.</li>
        <li>Keep your name and UPI ID correct, so teammates pay the right person.</li>
      </ul>
    ),
  },
  {
    title: "Captains and treasurers",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Only add players who have agreed to be added, with their real name and their own number. Tell them that you
          use {APP.name} for the team&apos;s money.
        </li>
        <li>
          Record costs, payments and refunds honestly and accurately. Every change is recorded with who made it, and
          players can see their own share of each match.
        </li>
        <li>Money you collect for the team is the team&apos;s. Look after it and hand it over when you stop collecting.</li>
      </ul>
    ),
  },
  {
    title: "Money between players",
    body: (
      <p>
        What a player owes is an agreement between that player and their team, not with us. {APP.name} shows the amounts
        that the captain and treasurer record. If you think an amount is wrong, talk to your captain first; you can also
        question an extra cost in the app or email us. We can help sort out mistakes in the records, but we can&apos;t
        make anyone pay, and we aren&apos;t responsible for money paid to the wrong person, a payment app that fails,
        or a debt someone doesn&apos;t pay.
      </p>
    ),
  },
  {
    title: "Fair use",
    body: (
      <>
        <p>Please don&apos;t:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>add fake players, fake costs or fake payments, or use {APP.name} to cheat or harass anyone;</li>
          <li>try to see other people&apos;s data, get around the app&apos;s rules, or break or overload it;</li>
          <li>copy lists of players or their details out of {APP.name};</li>
          <li>use {APP.name} for anything unlawful.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Your Form",
    body: (
      <p>
        Your Form (A+ to E) is worked out automatically from how quickly you pay your teams. It&apos;s a guide for your
        teams only, not a credit score, and it isn&apos;t shared outside {APP.name}.
      </p>
    ),
  },
  {
    title: "Your data",
    body: (
      <p>
        How we collect, use and protect your details is explained in our{" "}
        <Link href="/privacy" className={`${ui.link} normal-case`}>privacy notice</Link>. You can delete your account
        from your Profile at any time.
      </p>
    ),
  },
  {
    title: "If we limit or close an account",
    body: (
      <p>
        If someone breaks these terms, we may limit what they can do, suspend their account or close it. Where we
        reasonably can, we&apos;ll tell them why first and give them a chance to reply. Closing an account doesn&apos;t
        cancel money owed to a team, and match records stay so team totals still add up.
      </p>
    ),
  },
  {
    title: "The app itself",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>
          {APP.name} is free and provided &quot;as is&quot;. We work hard to keep it accurate and running, but we
          can&apos;t promise it will always be available or free of mistakes. Check important amounts with your team.
        </li>
        <li>We may change, add or remove features, or stop the service. If we stop, we&apos;ll give notice so teams can settle up.</li>
        <li>
          As far as the law allows, we aren&apos;t liable for indirect losses, or for losses caused by other people, by
          payment apps or by things outside our control. Nothing in these terms takes away rights you have by law.
        </li>
        <li>
          The {APP.name} name, logo and app belong to {OWNER}. The names, photos and records you add stay yours. The
          open-source parts we use are listed on our{" "}
          <Link href="/licences" className={`${ui.link} normal-case`}>Open-source licences</Link> page.
        </li>
      </ul>
    ),
  },
  {
    title: "Changes to these terms",
    body: (
      <p>
        We may update these terms. The date at the top shows the latest version. For an important change we&apos;ll
        announce it in the app first. If you keep using {APP.name} after a change, you accept the new terms; if you
        don&apos;t agree, you can delete your account.
      </p>
    ),
  },
  {
    title: "Law and disputes",
    body: (
      <p>
        These terms are governed by the laws of India. If something goes wrong, email us first and we&apos;ll try to
        sort it out within 30 days. Any dispute that can&apos;t be settled that way will be decided by the courts in New
        Delhi.
      </p>
    ),
  },
  {
    title: "Contact",
    body: (
      <p>
        Questions or complaints:{" "}
        <a className={`${ui.link} normal-case`} href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a>. We reply
        within 7 days.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <>
    <TopBar backTo="/" title="Terms of Service" />
    <main className={ui.page}>
      <div className="space-y-6">
        <Brand />
        <div className="space-y-1">
          <h1 className={ui.h1}>Terms of Service</h1>
          <p className={ui.hint}>The rules for using {APP.name}, in plain words. Last updated {UPDATED}.</p>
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
