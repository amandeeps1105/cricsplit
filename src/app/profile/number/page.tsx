import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/format";
import { NumberChange, type NumberChangeState } from "./NumberChange";
import { loginEnded } from "@/lib/auth/ended";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change your number" };

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Change your login number (G3): a link to your trusted email, then a WhatsApp
 * code to the new number. The old number isn't needed, so a lost SIM is fine.
 */
export default async function ChangeNumberPage() {
  const supabase = await createClient();
  const [{ data: { user }, error: userError }, { data, error }] = await Promise.all([supabase.auth.getUser(), supabase.rpc("my_number_change")]);
  if (loginEnded(userError)) redirect("/auth/ended");
  if (!user || error) redirect("/login");
  if (!user.phone) redirect("/verify-phone?next=/profile");
  const s = data as NumberChangeState;
  const email = s.email;

  let blocker: React.ReactNode = null;
  if (s.deletion_pending) {
    blocker = <>Your account is waiting to be deleted. <Link href="/profile/delete" className="font-semibold underline">Cancel that first</Link>, then change your number.</>;
  } else if (s.next_allowed) {
    blocker = <>Your number was changed recently. You can change it again from {when.format(new Date(s.next_allowed))}.</>;
  } else if (email.state === "none") {
    blocker = <>To change your number, first <b>add &amp; verify your email</b> in <Link href="/profile#email" className="font-semibold underline">Profile</Link>. We&apos;ll send a link there to confirm it&apos;s you.</>;
  } else if (email.state === "unverified") {
    blocker = <><b>Confirm your email first</b>: tap the link we sent you. You can send it again or cancel it in <Link href="/profile#email" className="font-semibold underline">Profile</Link>.</>;
  } else if (email.trusted_from && new Date(email.trusted_from) > new Date()) {
    blocker = <>Your email <b className="normal-case">{email.email}</b> can be used for this from {when.format(new Date(email.trusted_from))}. New emails wait 7 days, so nobody who borrows your phone can add theirs and move your account.</>;
  }

  return (
    <>
      <HeroHeader back="/profile" eyebrow="Your account" title="Change your number" />
      <main className={ui.pageHero}>
        <div className={`${ui.card} relative z-10 -mt-20 space-y-4 p-5`}>
          <p className="text-sm text-muted">Now: <b className="text-ink">{formatPhone(user.phone)}</b></p>
          {blocker ? (
            <p className="rounded-2xl bg-gold-soft px-3.5 py-3 text-sm text-gold-ink" role="note">{blocker}</p>
          ) : (
            <NumberChange state={s} />
          )}
        </div>
        <p className={`${ui.hint} mt-5`}>
          For your safety, a number change is confirmed by your email as well as the new number. Afterwards we let your old and new
          number and your email know, you&apos;re logged out everywhere else, and your old number can&apos;t be used on CricSplit for 7 days.
          Lost access to your email? Email {""}
          <a href="mailto:hello@cricsplit.com" className="font-semibold underline">hello@cricsplit.com</a>.
        </p>
      </main>
    </>
  );
}
