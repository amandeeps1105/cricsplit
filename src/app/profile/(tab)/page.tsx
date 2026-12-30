import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Avatar, Chip, GradeBadge, SectionTitle } from "@/components/kit";
import { Fold, OpenFromLink } from "@/components/Fold";
import { Ground, GroundSheet } from "@/components/Ground";
import { Board, COLUMN, GroundHead, PHOTO_LINE } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { MoreMenu } from "@/components/MoreMenu";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import {
  AlertIcon, ChartIcon, ChevronIcon, DocIcon, FlameIcon, GridIcon, HelpIcon, LockIcon, LogoutIcon, MailIcon, PhoneIcon, ShieldIcon, SunIcon,
  TrashIcon, UserIcon,
} from "@/components/icons";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile";
import { GRADE_HINTS, GRADE_LABELS, GRADES, payTime, PROVISIONAL_BELOW, streakText, type Grade } from "@shared/money/payScore";
import { playerTypesLabel } from "@shared/profile";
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
import { mustAnswer } from "@/lib/server/answered";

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

  const grade = profile.pay_grade as Grade | null;
  const types = playerTypesLabel(profile.player_types ?? []) || "Player";
  const played = profile.dues_count;

  mustAnswer();
  return (
    <>
      <GroundPreload photo="rope" />
      <Ground photo="rope" height={92.31} room={80} top={<>
        <GroundHead space={[60, 181]} actions={
          // Log Out and Delete Account (owner, 30 Dec 2026; they were two buttons at the end of the page).
          <MoreMenu title={profile.full_name} badge={<Avatar name={profile.full_name} src={profile.avatar_url} size={52} />}>
            <form action={signOut}>
              <button className={`${ui.moreItem} !border-t-0`}><LogoutIcon size={20} /> Log Out</button>
            </form>
            <Link href="/profile/delete" className={`${ui.moreItem} !border-t !text-owe`}>
              <TrashIcon size={20} /> {profile.deletion_requested_at ? "Account Deletion Requested" : "Delete Account"}
            </Link>
          </MoreMenu>
        }>
          <h1 className="sr-only">Profile</h1>
          {/* The photo starts level with the name, however long the text beside it is (owner, 24 Dec 2026). */}
          <div className="flex items-start gap-4 pt-3">
            <ProfilePhoto playerId={profile.id} name={profile.full_name} avatarUrl={profile.avatar_url} />
            <div className="min-w-0"><Steady>
              <p className="break-words font-display text-[2rem] font-medium leading-[1.08] !tracking-[-0.045em]" data-testid="profile-name">{profile.full_name}</p>
              {/* Your Form, as teammates see it when they tap your name. */}
              <p className={`${PHOTO_LINE} mt-0.5 max-[374px]:!text-[15px]`}>{types}</p>
              {/* The word opens "What Form Means" further down (owner, 26 Dec 2026; it had an ⓘ). */}
              <p className={`${PHOTO_LINE} flex flex-wrap items-center max-[374px]:!text-[15px]`} data-testid="profile-form">
                Form :&nbsp;
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  {grade && <GradeBadge grade={grade} size={26} />}
                  <a href="#form" aria-label={`${grade ? GRADE_LABELS[grade] : "Not rated yet"}: what Form means`} className="relative underline decoration-ink/30 underline-offset-4 after:absolute after:-inset-y-2 after:-right-2 after:left-0 hover:decoration-ink">
                    {grade ? GRADE_LABELS[grade] : "Not rated yet"}
                  </a>
                </span>
              </p>
              {!grade ? <p className="text-sm text-ink/85">Rated after your first match</p>
                : played < PROVISIONAL_BELOW && <p className="text-sm text-ink/85">Based on {played} match{played === 1 ? "" : "es"} so far</p>}
              {streak >= 2 && <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold"><FlameIcon size={15} /> {streakText(streak)}</p>}
            </Steady></div>
          </div>
        </GroundHead>
        <div className={`${COLUMN} pb-4`}>
          <Board label="Your record" facts={[
            { label: "Matches", value: played },
            { label: "On Time", value: played > 0 ? `${profile.on_time_pct ?? 0}%` : "–" },
            { label: "Pay Time", value: payTime(profile.avg_days_to_pay) },
          ]} />
        </div>
      </>}>
        <GroundSheet>
          <PageMain className={COLUMN}>
            <OpenFromLink />
            <div className={`${ui.card} divide-y divide-line`}><Steady>
              <Fold id="details" group="profile" icon={<UserIcon size={20} />} title="Your Details" hint="Name, player type, UPI ID">
                <ActionForm action={saveProfile} className="space-y-4" success="Saved.">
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
              </Fold>

              {/* Opens by itself when you come back from an email link or a number change. */}
              <Fold id="login" group="profile" icon={<LockIcon size={20} />} title="Login Details" hint="Number and email"
                open={!!emailNotice || numberNotice === "changed"} bodyClassName="py-1">
        {numberNotice === "changed" && (
          <p className={`${ui.success} mx-4 mt-3`} role="status">
            Number changed. We&apos;ve let your old and new number and your email know, and logged you out everywhere else.
          </p>
        )}
        {emailNotice && (
          <p className={`${emailNotice === "confirmed" || emailNotice === "half" ? ui.success : ui.error} mx-4 mt-3`}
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
        <div className="divide-y divide-line">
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

              </Fold>

              <Fold id="appearance" group="profile" icon={<SunIcon size={20} />} title="Appearance" hint="Day, night, or follow the phone">
                <ThemeSwitch />
              </Fold>

              <Fold id="form" group="profile" icon={<ChartIcon size={20} />} title="What Form Means" hint="How quickly you pay" bodyClassName="px-2 pb-4 pt-2">
                <ul className="divide-y divide-line" data-testid="form-list"><Steady>
                  {GRADES.map((g) => (
                    <li key={g} className={`flex min-h-14 items-center gap-3 px-2.5 py-2.5 ${g === grade ? "rounded-2xl !border-transparent bg-ink/[0.06]" : ""}`}>
                      <GradeBadge grade={g} size={34} />
                      <span className="min-w-0 leading-snug">
                        <span className="block font-semibold capitalize">{GRADE_LABELS[g]}{g === grade && " (You)"}</span>
                        <span className="block text-sm text-muted">{GRADE_HINTS[g]}</span>
                      </span>
                    </li>
                  ))}
                </Steady></ul>
                <p className={`${ui.hint} px-2.5 pt-3`}>Late means more than 3 days after the match is finalized. A payment counts from the moment you submit it, even while it&apos;s In Review. A payment marked &quot;not received&quot; counts as late. Recent matches count most, so you can always improve.</p>
              </Fold>
            </Steady></div>

            <SectionTitle>Help &amp; account</SectionTitle>
            <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
              <Row href="/help" icon={<HelpIcon size={20} />} title="Help & FAQs" />
              <Row href={`mailto:${APP.supportEmail}?subject=${encodeURIComponent("CricSplit help")}`} icon={<MailIcon size={20} />} title="Support" hint={APP.supportEmail} />
              <Row href="/privacy" icon={<ShieldIcon size={20} />} title="Privacy Notice" />
              <Row href="/terms" icon={<DocIcon size={20} />} title="Terms of Service" />
              <Row href="/profile/logins" icon={<PhoneIcon size={20} />} title="Your Logins" hint="Where you're logged in, and logging out the others" />
              <Row href="/profile/reports" icon={<AlertIcon size={20} />} title="Your Reports" hint="Problems you reported, and what came of them" />
              {isAdmin && <Row href="/admin" icon={<GridIcon size={20} />} title="Admin" hint="All teams and players" />}
            </Steady></ul>
          </PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}

/** One line of "Help & account": icon, name, and what's behind it. */
function Row({ href, icon, title, hint }: { href: string; icon: React.ReactNode; title: string; hint?: string }) {
  const className = "flex min-h-[4.25rem] w-full items-center gap-3 py-3 transition active:opacity-70";
  const body = (
    <>
      <span className="icon-tile">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {hint && <span className="block break-words text-sm text-muted">{hint}</span>}
      </span>
      <ChevronIcon size={18} className="shrink-0 text-muted" />
    </>
  );
  return <li>{href.startsWith("mailto:") ? <a href={href} className={className}>{body}</a> : <Link href={href} className={className}>{body}</Link>}</li>;
}
