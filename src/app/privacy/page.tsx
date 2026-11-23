import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

export const metadata: Metadata = { title: "Privacy notice" };

const OWNER = "Amandeep Singh";
const UPDATED = "23 November 2026";
const mail = (label?: string) => (
  <a className={`${ui.link} normal-case`} href={`mailto:${APP.supportEmail}`}>{label ?? APP.supportEmail}</a>
);

const sections: { title: string; body: React.ReactNode }[] = [
  {
    title: "Who we are",
    body: (
      <p>
        {APP.name} is run by {OWNER}, trading as {APP.name} (an MSME registered under Udyam), in New Delhi, India. He decides how your data is used and is
        responsible for it. Contact: {mail()}.
      </p>
    ),
  },
  {
    title: "Who it's for",
    body: <p>{APP.name} is for people aged 18 and over. We don&apos;t knowingly keep data about anyone younger.</p>,
  },
  {
    title: "What we store, and why",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Your name, and a photo if you add one</strong>, so your team knows who&apos;s who.</li>
        <li><strong>Your mobile number</strong>, to log you in with a WhatsApp code, so captains can add you to teams, and to send you the messages listed below.</li>
        <li><strong>Your email, if you sign in with Google or add one in Profile</strong>, as another way to log in. Only you can see it.</li>
        <li><strong>Your UPI ID, if you add it</strong>, so teammates can pay you. It&apos;s stored encrypted.</li>
        <li><strong>Your playing role</strong> (batter, bowler and so on), if you choose one.</li>
        <li><strong>The matches you play, your share of each, and your payments</strong> (with the UPI reference you enter), to work out who owes what.</li>
        <li><strong>Your Form (A+ to E) and on-time streak</strong>, worked out from how quickly you pay.</li>
        <li><strong>A record of every change</strong> to matches and payments, with who made it, so mistakes and disputes can be sorted out.</li>
      </ul>
    ),
  },
  {
    title: "What we don't store",
    body: (
      <p>
        No bank account or card details, address, date of birth, contacts or location. Money never passes through{" "}
        {APP.name}: you pay your treasurer or captain directly, by UPI or cash. When you crop a photo, it&apos;s redrawn
        on your phone, which removes hidden details such as where it was taken.
      </p>
    ),
  },
  {
    title: "Why we're allowed to use it",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Your consent</strong>, which you give when you sign up and accept these terms. You can withdraw it at any
          time by deleting your account.
        </li>
        <li>
          <strong>If your captain added you before you signed up</strong>, he gave us your name and number so the
          team&apos;s costs could be recorded. If you&apos;d rather not be on {APP.name}, tell your captain or email{" "}
          {mail("us")}, and we&apos;ll remove you.
        </li>
        <li>
          <strong>Keeping money records accurate</strong>: amounts owed and paid stay on the team&apos;s books, even after
          someone leaves, so every team&apos;s totals still add up.
        </li>
      </ul>
    ),
  },
  {
    title: "Notifications in the app",
    body: (
      <>
        <p>
          The bell at the top of the app lists what happened in your teams: match costs, payments, reminders, changes to
          what you owe, team news and changes to your account. Only you can see your notifications. Each one keeps a short
          line of text (team, match, amount, reason), when it happened and whether you&apos;ve opened it. Never your number,
          UPI ID or other players&apos; totals.
        </p>
        <p>
          We keep them for 90 days, and delete them when you delete your account. There are no push notifications for now.
          WhatsApp is only for the important ones, below.
        </p>
      </>
    ),
  },
  {
    title: "WhatsApp messages",
    body: (
      <>
        <p>We send WhatsApp messages from {APP.whatsappNumber} only about your teams and your money:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>your login code;</li>
          <li>an invite when a captain adds you to a team;</li>
          <li>when a payment you made is approved;</li>
          <li>when a payment you made is marked as not received, or the money never arrived, with the reason given;</li>
          <li>reminders when you owe for a finished match (a captain can switch these off for the team);</li>
          <li>when an extra cost or refund changes what you owe;</li>
          <li>when your login number, email or UPI ID is changed, so you can stop it if it wasn&apos;t you (to the old and the new number).</li>
        </ul>
        <p>
          If a captain added you and you haven&apos;t logged in yet, you get only the team invite. Reminders and other
          messages start once you&apos;ve logged in and accepted our terms.
        </p>
        <p>
          We never send advertising, and we never share your number with anyone for marketing. We keep a record that a
          message was sent (not its words) for 12 months.
        </p>
      </>
    ),
  },
  {
    title: "Keeping your account safe",
    body: (
      <>
        <p>
          A change to how you log in or get paid is confirmed in two ways, so someone who only has your unlocked phone, or
          only your email, can&apos;t take your account or redirect team money:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Changing your <strong>UPI ID</strong> needs a WhatsApp code. For 48 hours afterwards, if you collect for a team, your teammates are told to check with you before paying.</li>
          <li>Adding or changing your <strong>email</strong> needs a WhatsApp code too. A newly added email can be used to change your number 7 days after you confirm it.</li>
          <li>Changing your <strong>login number</strong> needs a link sent to that email, and a WhatsApp code to the new number.</li>
        </ul>
        <p>
          After a number or email change we tell your old and new number and email (WhatsApp and email), log you out on
          your other phones, and your old number can&apos;t be used on {APP.name} for 7 days. Each can be changed once a
          week. If it wasn&apos;t you, email {mail("us")}: within 7 days the admin can check with you and put it back.
        </p>
        <p>
          For this we keep: when your email was confirmed; for 7 days, your previous and new number or email (encrypted, so
          a change can be undone) and a scrambled fingerprint of your old number (to hold it); and for 30 days, a record that
          a change was asked for (with only a scrambled code, never the link itself).
        </p>
      </>
    ),
  },
  {
    title: "Who can see what",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Your teammates</strong> see your name, photo, role and Form. They don&apos;t see your phone number, your
          total dues or your payment history.
        </li>
        <li>
          <strong>Everyone who played a match</strong> sees how that match was split: each player&apos;s share, any reduced
          fee or waiver, and whether each player has paid his share of that match (Paid, In Review, Part paid or Not
          paid). This keeps every split open and fair.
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
          <strong>The admin</strong> ({OWNER}) can see players, teams and matches to fix problems, always with numbers and
          UPI IDs masked. Every admin change is recorded.
        </li>
        <li>
          <strong>Nobody</strong> can download a list of players. We never sell your data.
        </li>
      </ul>
    ),
  },
  {
    title: "Companies that help run CricSplit",
    body: (
      <>
        <p>
          We use a few trusted service providers, only to run {APP.name} and under contracts that protect your data:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Database and hosting providers</strong>: store your data and run the app, in India.</li>
          <li><strong>WhatsApp (Meta)</strong>: delivers login codes and the messages above.</li>
          <li><strong>Google</strong>: only if you choose to sign in with Google.</li>
          <li><strong>Email providers</strong>: send the links that confirm your email address or a new number, the account-safety notices above, and hold the emails you send us.</li>
          <li><strong>An error-reporting service</strong>: tells us when something breaks, with names, numbers and other personal details removed first.</li>
          <li><strong>A code-hosting service</strong>: keeps an encrypted nightly backup of the database for 30 days.</li>
        </ul>
        <p>
          Some of them may handle data outside India, as Indian law allows. Email {mail("us")} for the full list.
        </p>
      </>
    ),
  },
  {
    title: "Cookies and your phone",
    body: (
      <p>
        We use one login cookie to keep you signed in, and your phone remembers a few settings (light or dark look, the UPI
        app you last paid with, whether amounts are hidden, which announcements you&apos;ve read, whether you&apos;ve seen
        the intro). No advertising or tracking cookies, and no
        analytics that follow you around the web.
      </p>
    ),
  },
  {
    title: "How long we keep it",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Your account: until you delete it.</li>
        <li>
          After you delete it: your name, number, email, UPI ID and photo are erased. Past match amounts stay without
          your name, so team totals still add up.
        </li>
        <li>
          A scrambled fingerprint of your number: 12 months after deletion, so a payment record can&apos;t be wiped by
          deleting and signing up again. It can&apos;t be turned back into your number. If a team gave up on money you owed
          and that number is used on {APP.name} again within those 12 months, your past matches, Form and that debt come
          back, and the number can&apos;t do anything for 6 months unless you settle it with the team. Otherwise the number
          starts fresh (numbers get passed on to new people); if it&apos;s you and you&apos;d like your history back, email{" "}
          {mail("us")} and we&apos;ll restore it.
        </li>
        <li>After changing your number or email: your previous and new details, 7 days (for an undo); the hold on your old number, 7 days.</li>
        <li>Notifications in the app: 90 days.</li>
        <li>WhatsApp and email message records: 12 months.</li>
        <li>Backups: 30 days.</li>
        <li>Team records (matches, payments, the change log): as long as the team exists.</li>
      </ul>
    ),
  },
  {
    title: "How it's protected",
    body: (
      <p>
        Data is encrypted in transit and at rest, UPI IDs are encrypted separately, and access rules are enforced by the
        database itself, not just the app. Admin pages need a fresh WhatsApp code. If your data is ever exposed, we&apos;ll
        tell you on WhatsApp or by email, say what happened and what to do, and report it to the Data Protection Board of
        India as the law requires.
      </p>
    ),
  },
  {
    title: "Your rights",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>See your data on your Home and Profile, and correct your name, photo and UPI ID at any time.</li>
        <li>Ask us for a summary of the data we hold about you and who it&apos;s shared with.</li>
        <li>
          Delete your account from Profile. If you owe nothing, your details are erased straight away. If you still owe a
          team money, deletion completes once that&apos;s settled or your captain writes it off.
        </li>
        <li>Name someone who can use these rights for you if you&apos;re unable to.</li>
        <li>
          Complain. Our grievance officer is {OWNER}: {mail()}. We reply within 7 days. If you&apos;re not happy with our
          answer, you can complain to the Data Protection Board of India.
        </li>
      </ul>
    ),
  },
  {
    title: "Changes to this notice",
    body: (
      <p>
        If we change how we use your data, we&apos;ll update this page and announce important changes in the app first.
      </p>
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
            In plain words: what {APP.name} keeps about you, and why. Last updated {UPDATED}. See also our{" "}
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
