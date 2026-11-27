import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, GradeBadge, HeroCard, HeroHeader, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { ChevronIcon, DocIcon, FlameIcon, HelpIcon, LogoutIcon, MailIcon, ShieldIcon, TrashIcon } from "@/components/icons";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile, playerTypesLabel } from "@/lib/profile";
import { GRADE_HINTS, GRADE_LABELS, GRADES, PROVISIONAL_BELOW } from "@/lib/money/payScore";
import { signOut } from "../../dashboard/actions";
import { saveProfile } from "../actions";
import { formatPhone } from "@/lib/format";
import { EMAIL_VERIFY_LIVE, PHONE_OTP_LIVE } from "@/lib/supabase/env";
import { EmailRow } from "../EmailRow";
import { PlayerTypePicker } from "../PlayerTypePicker";
import { ProfilePhoto } from "../ProfilePhoto";
import { ThemeSwitch } from "../ThemeSwitch";
import { UpiField } from "../UpiField";
import { loginEnded } from "@/lib/auth/ended";
import { HINTS, LIMITS } from "@shared/text-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ email?: string; number?: string }> }) {
  const { email: emailNotice, number: numberNotice } = await searchParams;
  const supabase = await createClient();
  const [profile, { data: isAdmin }, { data: { user }, error: userError }, { data: streakData }, { data: upiStatus }] = await Promise.all([
    getMyProfile(supabase), supabase.rpc("is_admin_account"), supabase.auth.getUser(),
    // How many matches in a row were paid on time (read-only; 0 before the database has it).
    supabase.rpc("my_on_time_streak"),
    // Whether changing the UPI ID needs a WhatsApp code, and whether one was just entered.
    supabase.rpc("my_upi_status"),
  ]);
  // When your email can be used to change your number, and when it can next be changed.
  const { data: emailTrust } = await supabase.rpc("my_email_trust");
  const trust = (emailTrust ?? {}) as { trusted_from?: string | null; next_allowed?: string | null; fresh?: boolean };
  const upi = (upiStatus ?? {}) as { code_needed?: boolean; confirmed?: boolean };
  // Logged out elsewhere (e.g. after a number or email change): clear this tab's login.
  if (loginEnded(userError)) redirect("/auth/ended");
  const streak = typeof streakData === "number" ? streakData : 0;
  if (!profile) redirect("/login");
  // The number you log in with (and whether it's verified) comes from your login itself.
  const phone = user?.phone || null;
  const phoneVerified = !!user?.phone_confirmed_at;

  return (
    <>
      <HeroHeader title="Profile" eyebrow="Your Form and details" />
      <main className={ui.pageHero}>
        <HeroCard>
          {/* Membership card: your Form, like a card in your wallet. */}
          <div className="flex items-center gap-3.5">
            <ProfilePhoto playerId={profile.id} name={profile.full_name} avatarUrl={profile.avatar_url} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl font-semibold">{profile.full_name}</p>
              <p className="truncate text-[13px] text-muted">{playerTypesLabel(profile.player_types) || "Player"}</p>
            </div>
          </div>
          <div className="mt-6 flex min-h-7 items-center justify-between gap-3">
            <p className="label-mono text-muted">Form</p>
            {streak >= 2 && (
              <span className="obs-chip"><FlameIcon size={14} /> {streak} on time in a row</span>
            )}
          </div>
          <p className="mt-1 flex min-w-0 items-baseline gap-2.5">
            {profile.pay_grade && <span className="amount-hero text-[3.6rem]">{profile.pay_grade}</span>}
            <span className="truncate font-display text-lg font-medium capitalize">{profile.pay_grade ? GRADE_LABELS[profile.pay_grade] : "New, no history yet"}</span>
          </p>
          <p className="mt-1 text-[13px] text-muted">
            {profile.pay_grade
              ? profile.dues_count < PROVISIONAL_BELOW
                ? `Based on ${profile.dues_count} match${profile.dues_count === 1 ? "" : "es"} so far`
                : `${profile.on_time_pct ?? 0}% paid on time across ${profile.dues_count} matches`
              : "Rated after your first match"}
          </p>
          {profile.dues_count > 0 && (
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
              <div><dt className="label-mono text-[9.5px] text-faint">Matches</dt><dd className="amount-hero mt-1.5 text-[1.4rem] font-normal">{profile.dues_count}</dd></div>
              <div><dt className="label-mono text-[9.5px] text-faint">On time</dt><dd className="amount-hero mt-1.5 text-[1.4rem] font-normal">{profile.on_time_pct ?? 0}%</dd></div>
              <div><dt className="label-mono text-[9.5px] text-faint">Pay time</dt><dd className="amount-hero mt-1.5 whitespace-nowrap text-[1.4rem] font-normal">{payTime(profile.avg_days_to_pay)}</dd></div>
            </dl>
          )}
        </HeroCard>
        <div className={`${ui.card} mt-3 flex items-center justify-between px-4 py-3`} aria-hidden>
          {GRADES.map((g) => (
            <span key={g} className={g === profile.pay_grade ? "scale-[1.18]" : "opacity-35"}><GradeBadge grade={g} size={28} /></span>
          ))}
        </div>

        <SectionTitle>Your details</SectionTitle>
        <ActionForm action={saveProfile} className={`${ui.card} space-y-4 p-4`} success="Saved.">
          <div>
            <label htmlFor="full_name" className={ui.label}>Name</label>
            <input id="full_name" name="full_name" defaultValue={profile.full_name} maxLength={LIMITS.playerName} className={ui.input} required />
            <p className={`${ui.hint} mt-1`}>{HINTS.playerName}</p>
          </div>
          <div>
            <p className={ui.label}>Player type</p>
            <PlayerTypePicker initial={profile.player_types ?? []} />
          </div>
          <UpiField saved={profile.upi_full ?? ""} masked={profile.upi_id} phone={phone}
            codeNeeded={upi.code_needed ?? !!profile.upi_full} confirmed={!!upi.confirmed} />
          <SubmitButton>Save changes</SubmitButton>
        </ActionForm>

        <SectionTitle>Login details</SectionTitle>
        {numberNotice === "changed" && (
          <p className={`${ui.success} mb-3`} role="status">
            Number changed. We&apos;ve let your old and new number and your email know, and logged you out everywhere else.
          </p>
        )}
        {emailNotice && (
          <p className={`${emailNotice === "confirmed" || emailNotice === "half" ? ui.success : ui.error} mb-3`}
            role={emailNotice === "confirmed" || emailNotice === "half" ? "status" : "alert"}>
            {emailNotice === "confirmed"
              ? "Email confirmed."
              : emailNotice === "half"
                ? "That link worked. One more step: tap the link in your other inbox to finish changing your email."
                : emailNotice === "expired"
                  ? "That link has expired or was replaced by a newer one. Ask for new links below and use them within an hour."
                  : "That email link didn't work. Ask for new links below."}
          </p>
        )}
        <div className={`${ui.card} divide-y divide-line`}>
          <div className="flex items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold capitalize text-muted">Mobile number</p>
              <p className="font-semibold">{phone ? formatPhone(phone) : "Not added yet"}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {phone && phoneVerified && <Chip tone="green">Verified</Chip>}
                <span className="text-xs text-muted">
                  {!PHONE_OTP_LIVE
                    ? "Adding a number with a WhatsApp code is coming soon."
                    : phone
                      ? "Log in with a WhatsApp code. Others see it masked."
                      : "Add it to log in with a WhatsApp code."}
                </span>
              </div>
            </div>
            {PHONE_OTP_LIVE && (
              <Link href={phone ? "/profile/number" : "/verify-phone?next=/profile"} className={`${phone ? ui.buttonSmall : ui.buttonSmallPrimary} shrink-0`}>
                {phone ? "Change" : "Add & verify"}
              </Link>
            )}
          </div>
          <EmailRow email={user?.email || null} verified={!!user?.email_confirmed_at} pending={user?.new_email || null} canEdit={EMAIL_VERIFY_LIVE}
            phone={phone} fresh={!!trust.fresh} trustedFrom={trust.trusted_from ?? null} nextAllowed={trust.next_allowed ?? null} />
        </div>

        <SectionTitle>Appearance</SectionTitle>
        <div className={`${ui.card} p-4`}>
          <ThemeSwitch />
        </div>

        <SectionTitle>What Form means<Tip id="form" label="Form" /></SectionTitle>
        <ul className={`${ui.card} divide-y divide-line`}>
          {GRADES.map((g) => (
            <li key={g} className={`flex min-h-14 items-center gap-3 px-4 py-2.5 ${g === profile.pay_grade ? "bg-wash" : ""}`}>
              <GradeBadge grade={g} size={32} />
              <span className="font-semibold capitalize">{GRADE_LABELS[g]}{g === profile.pay_grade && <span className="ml-2 text-xs font-medium text-muted">(you)</span>}</span>
              <span className="ml-auto text-right text-sm text-muted">{GRADE_HINTS[g]}</span>
            </li>
          ))}
        </ul>
        <p className={`${ui.hint} mt-2`}>Late means more than 3 days after the match is finalized. A payment counts from the moment you submit it, even while it&apos;s In Review. A payment marked &quot;not received&quot; counts as late. Recent matches count most, so you can always improve.</p>

        {isAdmin && (
          <Link href="/admin" className={`${ui.card} mt-6 flex min-h-14 items-center justify-between px-4 py-3.5 font-semibold`}>
            <span>Admin</span>
            <span className="text-sm font-semibold text-muted">All teams and players</span>
          </Link>
        )}

        <SectionTitle>Help &amp; account</SectionTitle>
        <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
          <li>
            <Link href="/help" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-wash text-ink"><HelpIcon size={19} /></span>
              <span className="flex-1 font-semibold">Help &amp; FAQs</span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </li>
          <li>
            <a href={`mailto:${APP.supportEmail}?subject=${encodeURIComponent("CricSplit help")}`} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-wash text-ink"><MailIcon size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Support</span>
                <span className="block truncate text-sm text-muted">{APP.supportEmail}</span>
              </span>
              <ChevronIcon size={18} className="text-muted" />
            </a>
          </li>
          <li>
            <Link href="/privacy" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-wash text-ink"><ShieldIcon size={19} /></span>
              <span className="flex-1 font-semibold">Privacy notice</span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </li>
          <li>
            <Link href="/terms" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-wash text-ink"><DocIcon size={19} /></span>
              <span className="flex-1 font-semibold">Terms of Service</span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </li>
          <li>
            <Link href="/profile/logins" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-wash text-ink"><ShieldIcon size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Your logins</span>
                <span className="block truncate text-sm text-muted">Where you&apos;re logged in, and logging out the others</span>
              </span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </li>
          <li>
            <Link href="/profile/reports" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-wash text-ink"><HelpIcon size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Your reports</span>
                <span className="block truncate text-sm text-muted">Problems you reported, and what came of them</span>
              </span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </li>
          <li>
            <form action={signOut}>
              <button className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ball-soft text-owe"><LogoutIcon size={19} /></span>
                <span className="flex-1 font-semibold text-owe">Log out</span>
              </button>
            </form>
          </li>
          <li>
            <Link href="/profile/delete" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-wash">
              <TrashIcon size={20} className="text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-muted">
                  {profile.deletion_requested_at ? "Account deletion requested" : "Delete account"}
                </span>
              </span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </li>
        </ul>
      </main>
    </>
  );
}

/** Average days to pay, in words for the Form card. */
function payTime(days: number | null) {
  if (days === null || days === undefined) return "–";
  const d = Number(days);
  if (d < 1) return "Same day";
  const r = Math.round(d * 10) / 10;
  return `${r} day${r === 1 ? "" : "s"}`;
}
