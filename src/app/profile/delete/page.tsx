import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getDeletionCheck } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { shortDate } from "@/lib/format";
import { APP } from "@/config/app";
import { cancelDeletion, deleteMyAccount } from "./actions";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Delete account" };

export default async function DeleteAccountPage() {
  const supabase = await createClient();
  const check = await getDeletionCheck(supabase);
  if (!check) redirect("/login");

  const owes = check.teams.filter((t) => t.net > 0);
  const owed = check.teams.filter((t) => t.net < 0);
  const blocked = check.captain_of.length > 0;

  return (
    <>
      <TopBar back="/profile" title="Delete account" />
      <main className={ui.page}>
        <h1 className={ui.h1}>Delete your account</h1>

        <div className={`${ui.card} mt-5 space-y-3 p-4 text-sm`}>
          <p className="font-bold capitalize">What gets erased</p>
          <p className="text-muted">
            Your name, mobile number, UPI ID, photo and player types, and your login. You&apos;ll be removed from every team.
          </p>
          <p className="font-bold capitalize">What stays</p>
          <p className="text-muted">
            Past match amounts and payments stay, without your name (shown as &quot;Former player&quot;), so your teams&apos;
            totals still add up.
          </p>
          <p className="font-bold capitalize">What we remember for 12 months</p>
          <p className="text-muted">
            A scrambled fingerprint of your number, which can&apos;t be turned back into it. If a team gave up on money you owed
            and this number comes back within 12 months, that record and your Form come back with it, and the number can&apos;t
            do anything for 6 months unless you settle it. Otherwise it starts fresh; email us if you&apos;d like your history back.
          </p>
          <p className="font-bold capitalize">Signing up again</p>
          <p className="text-muted">
            This number can&apos;t sign up again for 30 days after you delete, and a number can be deleted at most twice in 12 months.
          </p>
        </div>

        {blocked && (
          <div className="mt-4 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            <p className="font-semibold">First hand over captaincy of:</p>
            <ul className="mt-1.5 space-y-1">
              {check.captain_of.map((t) => (
                <li key={t.team_id}>
                  <Link href={`/teams/${t.team_id}/players`} className="font-semibold underline underline-offset-2">{t.name}</Link>
                  {" "}(open the team, then &quot;Make captain&quot; on another player)
                </li>
              ))}
            </ul>
          </div>
        )}

        {owes.length > 0 && (
          <div className="mt-4 rounded-2xl border border-line bg-card px-4 py-3 text-sm">
            <p className="font-semibold">Still open:</p>
            <ul className="mt-1.5 space-y-1 text-muted">
              {owes.map((t) => (
                <li key={t.team_id}>
                  {t.held > 0 && t.balance <= 0
                    ? <>You hold {formatRupees(t.net)} of {t.name}&apos;s money. Hand it to the captain or treasurer.</>
                    : <>You owe <Link href={`/teams/${t.team_id}/pay`} className={ui.link}>{t.name}</Link> {formatRupees(t.net)}.</>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-muted">
              Your account is deleted automatically once this is settled, or your captain writes it off.
            </p>
          </div>
        )}

        {owed.length > 0 && !check.requested_at && (
          <div className="mt-4 rounded-2xl border border-ball/30 bg-ball-soft px-4 py-3 text-sm text-owe">
            {owed.map((t) => (
              <p key={t.team_id}>{t.name} owes you {formatRupees(-t.net)}. Deleting your account gives this up.</p>
            ))}
          </div>
        )}

        {check.requested_at ? (
          <div className={`${ui.card} mt-6 p-4`}>
            <p className="font-bold">Deletion requested on {shortDate(check.requested_at.slice(0, 10))}</p>
            <p className="mt-1 text-sm text-muted">
              Your photo has been removed. The rest is erased by itself once everything above is settled. Changed your mind? You can keep your account.
            </p>
            <ActionForm action={cancelDeletion} className="mt-3">
              <SubmitButton className={ui.buttonSmall} pending="Working…">Keep my account</SubmitButton>
            </ActionForm>
          </div>
        ) : (
          !blocked && !check.confirmed_until ? (
            <div className="mt-6">
              <ConfirmItsYou phone={check.login_phone} title="1. Confirm it's you" next="/profile/delete"
                codeLabel="Enter the code we just sent to confirm deleting your account" />
              <p className={`${ui.card} mt-3 p-4 text-sm text-muted`}>
                <span className="font-bold text-ink">2. Delete</span>
                <br />
                Available once you&apos;ve confirmed.
              </p>
            </div>
          ) : !blocked && (
            <ActionForm action={deleteMyAccount} className={`${ui.card} mt-6 space-y-4 p-4`}>
              <p className="flex items-center gap-2 text-sm font-semibold text-pitch">
                <span aria-hidden>✓</span> Confirmed it&apos;s you. Finish within 10 minutes.
              </p>
              <label className="flex items-start gap-3 text-sm normal-case">
                <input type="checkbox" name="confirm" value="yes" required className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-ball)]" />
                <span>
                  I understand my account will be deleted{owes.length > 0 ? " once what's open is settled" : ""}, and this can&apos;t be undone.
                </span>
              </label>
              <SubmitButton className={`${ui.buttonDanger} w-full py-3 text-base`} pending="Deleting…">
                {owes.length > 0 ? "Request deletion" : "Delete my account"}
              </SubmitButton>
            </ActionForm>
          )
        )}

        <p className={`${ui.hint} mt-6`}>
          Can&apos;t use the app any more? Email <a href={`mailto:${APP.supportEmail}`} className={`${ui.link} normal-case`}>{APP.supportEmail}</a> from
          anywhere and we&apos;ll do it for you.
        </p>
      </main>
    </>
  );
}
