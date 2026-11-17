import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Chip, EmptyState, GradeBadge, HeroCard, HeroHeader, SectionTitle, TeamBadge } from "@/components/kit";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile";
import { getCreationAccess, getMyTeams, type Match } from "@/lib/data";
import { WelcomeTour } from "@/components/WelcomeTour";
import { InstallCard } from "@/components/InstallCard";
import { Announcement, type AnnouncementData } from "@/components/Announcement";
import { formatRupees } from "@/lib/money/split";
import { GRADE_LABELS } from "@/lib/money/payScore";
import { longDate, todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };

interface TeamDues {
  team_id: string;
  team_name: string;
  member_status: "active" | "removed";
  owed_paise: number;
  paid_in_paise: number;
  net_paise: number;
  pending_claims_paise: number;
}

const MATCH_COLS = "id, team_id, match_date, opponent, venue, status, finalized_at";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function HomePage() {
  const supabase = await createClient();
  const today = todayIST();
  // Everything in one round: each extra round is another trip to the database.
  const [profile, { data }, { teams, managed }, { data: upcoming }, { data: recent }, access, { data: hold }, { data: claimed }, { data: questionedRows }, { data: notice }] = await Promise.all([
    getMyProfile(supabase),
    supabase.rpc("player_dues"),
    getMyTeams(supabase),
    supabase.from("matches").select(MATCH_COLS).gte("match_date", today).order("match_date").limit(1),
    supabase.from("matches").select(MATCH_COLS).lt("match_date", today).order("match_date", { ascending: false }).limit(1),
    getCreationAccess(supabase),
    // A number that left a "give up" debt is on hold for a while.
    supabase.rpc("my_hold"),
    // Payments waiting for approval (kept below for the teams he manages).
    supabase.from("payments").select("team_id").eq("status", "claimed"),
    // Captains: extra costs players have questioned.
    supabase.rpc("my_questioned_adjustments"),
    // The admin's announcement, if one is showing.
    supabase.rpc("current_announcement", { p_place: "home" }),
  ]);
  const announcement = ((notice ?? []) as AnnouncementData[])[0] ?? null;
  const questioned = (questionedRows ?? []) as { match_id: string; team_name: string; reason: string }[];
  if (!profile) redirect("/login");
  if (Array.isArray(hold) && hold.length > 0) redirect("/on-hold");
  if (!profile.history_consent_at) redirect("/welcome");
  // New players (finished the welcome step in the last 2 weeks) get 3 quick slides once.
  const isNew = Date.now() - new Date(profile.history_consent_at).getTime() < 14 * 24 * 3600 * 1000;
  const managedIds = new Set(managed.map((t) => t.id));
  const inReview = new Map<string, number>();
  for (const r of (claimed ?? []) as { team_id: string }[]) {
    if (managedIds.has(r.team_id)) inReview.set(r.team_id, (inReview.get(r.team_id) ?? 0) + 1);
  }
  const inReviewTotal = [...inReview.values()].reduce((a, b) => a + b, 0);
  const reviewHref = inReview.size === 1 ? `/teams/${[...inReview.keys()][0]}/payments` : "/payments";

  // If I collect a team's money, a positive position is money I'm holding, not a debt.
  const collects = new Set(teams.filter((t) => (t.treasurer_id ?? t.captain_id) === profile.id).map((t) => t.id));
  const rows = ((data ?? []) as TeamDues[]).map((t) => {
    const net = Number(t.net_paise);
    const mine = collects.has(t.team_id);
    return {
      ...t,
      role: teams.find((x) => x.id === t.team_id)?.role ?? "player",
      owe: mine ? 0 : Math.max(0, net),
      owedToMe: Math.max(0, -net),
      holding: mine ? Math.max(0, net) : 0,
      owedTotal: Number(t.owed_paise),
      paidTotal: Number(t.paid_in_paise),
      pending: Number(t.pending_claims_paise),
    };
  });
  const owe = rows.reduce((s, t) => s + t.owe, 0);
  const myInReview = rows.reduce((s, t) => s + (collects.has(t.team_id) ? 0 : t.pending), 0);
  const owing = rows.filter((t) => t.owe > 0);
  const playerRows = rows.filter((t) => !collects.has(t.team_id));
  const owedAll = playerRows.reduce((s, t) => s + t.owedTotal, 0);
  const paidAll = playerRows.reduce((s, t) => s + t.paidTotal, 0);
  const settledPct = owedAll > 0 ? Math.min(100, Math.round((100 * paidAll) / owedAll)) : 100;
  const holding = rows.reduce((s, t) => s + t.holding, 0);
  const owedToMe = rows.reduce((s, t) => s + t.owedToMe, 0);
  const payHref = owing.length === 1 ? `/teams/${owing[0].team_id}/pay` : "/payments";
  const closedIds = new Set(teams.filter((t) => t.closed_at).map((t) => t.id));
  // Closed teams are settled; they live under Teams > Closed teams.
  const active = rows.filter((t) => t.member_status === "active" && !closedIds.has(t.team_id));

  const next = ((upcoming ?? [])[0] ?? (recent ?? [])[0]) as Match | undefined;
  const nextTeam = next ? teams.find((t) => t.id === next.team_id) : undefined;
  const isUpcoming = !!(upcoming ?? []).length;

  return (
    <>
      {isNew && <WelcomeTour />}
      <HeroHeader
        eyebrow={greeting()}
        title={`${profile.full_name.split(" ")[0]} 🏏`}
        action={
          <Link href="/profile" aria-label="Your Form">
            <GradeBadge
              pill
              grade={profile.pay_grade}
              label={profile.pay_grade ? GRADE_LABELS[profile.pay_grade] : "New, no history yet"}
            />
          </Link>
        }
      />
      <main className={ui.pageHero}>
        <HeroCard>
          <p className="text-sm font-semibold capitalize text-muted">{owe > 0 ? "You owe" : "You owe nothing"}</p>
          <p className={`numerals text-[2.9rem] font-extrabold leading-tight ${owe > 0 ? "text-owe" : "text-pitch"}`}>
            {formatRupees(owe)}
          </p>
          {owedAll > 0 && (
            <>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-wash" role="progressbar" aria-valuenow={settledPct} aria-valuemin={0} aria-valuemax={100} aria-label="Settled">
                <div className="h-full rounded-full bg-gradient-to-r from-turf-bright to-turf-deep" style={{ width: `${settledPct}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-xs font-semibold capitalize text-muted">
                <span>{formatRupees(paidAll)} paid so far</span>
                <span>{settledPct}% settled</span>
              </div>
            </>
          )}
          {myInReview > 0 && (
            <p className="mt-3 rounded-xl bg-gold-soft px-3 py-2 text-sm font-medium text-gold-ink">
              {formatRupees(myInReview)} you&apos;ve paid is In Review. Your payment time is locked.
            </p>
          )}
          {(holding > 0 || owedToMe > 0) && (
            <p className="mt-3 rounded-xl bg-turf px-3 py-2 text-sm font-medium text-pitch">
              {holding > 0 && `You're holding ${formatRupees(holding)} of team money. `}
              {owedToMe > 0 && `Your teams owe you ${formatRupees(owedToMe)}.`}
            </p>
          )}
          {owe > 0 ? (
            <Link href={payHref}
              className="mt-4 flex min-h-12 items-center justify-center rounded-2xl bg-ball px-4 text-base font-extrabold text-white shadow-[0_10px_20px_-10px_rgb(226_59_46/0.9)] transition active:scale-[0.98]">
              Pay {formatRupees(owe)} now
            </Link>
          ) : (
            <p className="mt-2 text-sm font-semibold text-pitch">All square. Nothing to pay.</p>
          )}
        </HeroCard>

        <Announcement data={announcement && { id: announcement.id, title: announcement.title, body: announcement.body }} className="mt-4" />

        {inReviewTotal > 0 && (
          <Link href={reviewHref}
            className="mt-4 flex items-center gap-3 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 transition active:scale-[0.99]">
            <span className="numerals grid h-9 min-w-9 place-items-center rounded-full bg-ball px-2 text-base font-extrabold text-white">{inReviewTotal}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold capitalize text-gold-ink">Payments In Review</span>
              <span className="block text-sm text-gold-ink">Check your account and approve, or mark not received.</span>
            </span>
            <ChevronIcon size={18} />
          </Link>
        )}

        <InstallCard />

        {questioned.length > 0 && (
          <Link href={`/matches/${questioned[0].match_id}`}
            className="mt-4 flex items-center gap-3 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 transition active:scale-[0.99]">
            <span className="numerals grid h-9 min-w-9 place-items-center rounded-full bg-ball px-2 text-base font-extrabold text-white">{questioned.length}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-gold-ink">Extra cost questioned</span>
              <span className="block truncate text-sm text-gold-ink">{questioned[0].team_name}: {questioned[0].reason}. Answer, correct or cancel it.</span>
            </span>
            <ChevronIcon size={18} />
          </Link>
        )}

        {next && nextTeam && (
          <>
            <SectionTitle action={<Link href={`/teams/${next.team_id}`} className="text-sm font-bold text-pitch">All matches</Link>}>
              {isUpcoming ? "Next match" : "Last match"}
            </SectionTitle>
            <Link href={`/matches/${next.id}`}
              className="relative block overflow-hidden rounded-3xl bg-panel px-5 py-4 text-white transition active:scale-[0.99]">
              <span aria-hidden className="absolute -bottom-10 -right-8 h-36 w-36 rounded-full border-[18px] border-white/5" />
              <p className="text-xs font-semibold text-board-text">
                {longDate(next.match_date)}
                {next.venue ? `, ${next.venue}` : ""}
              </p>
              <div className="mt-3 flex items-center justify-between">
                <span className="flex w-24 flex-col items-center gap-1.5 text-center text-[13px] font-bold">
                  <TeamBadge name={nextTeam.name} logoUrl={nextTeam.logo_url} />
                  <span className="line-clamp-1">{nextTeam.name}</span>
                </span>
                <span className="rounded-full bg-bail px-2.5 py-1 text-sm font-extrabold text-ink">VS</span>
                <span className="flex w-24 flex-col items-center gap-1.5 text-center text-[13px] font-bold">
                  <TeamBadge name={next.opponent ?? "TBD"} tone="blue" />
                  <span className="line-clamp-1">{next.opponent ?? "Opponent"}</span>
                </span>
              </div>
              {next.status === "draft" && !isUpcoming && <p className="mt-3 text-center text-xs text-bail">Costs not finalized yet</p>}
            </Link>
          </>
        )}

        <SectionTitle
          action={access.canCreateTeam && <Link href="/teams/new" className={ui.buttonSmall}><PlusIcon size={16} /> New team</Link>}
        >
          My teams
        </SectionTitle>
        {active.length === 0 ? (
          <EmptyState title="No teams yet">
            {access.canCreateTeam
              ? "Captains: create your team and add your squad. Players: your team appears here once your captain adds your number."
              : "Your team appears here once your captain adds your number."}
          </EmptyState>
        ) : (
          <ul className="space-y-2.5">
            {active.map((t) => (
              <li key={t.team_id}>
                <Link href={`/teams/${t.team_id}`}
                  className="flex items-center gap-3 rounded-[1.25rem] bg-card px-4 py-3.5 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)] transition active:scale-[0.99]">
                  <TeamBadge name={t.team_name} size={42} logoUrl={teams.find((x) => x.id === t.team_id)?.logo_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{t.team_name}</span>
                    <span className="mt-0.5 flex gap-1.5">
                      {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
                      {t.pending > 0 && <Chip>{formatRupees(t.pending)} awaiting confirmation</Chip>}
                    </span>
                  </span>
                  <TeamAmount owe={t.owe} owedToMe={t.owedToMe} holding={t.holding} />
                  <ChevronIcon size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

function TeamAmount({ owe, owedToMe, holding }: { owe: number; owedToMe: number; holding: number }) {
  if (owe > 0) return <span className="numerals text-lg font-extrabold text-owe">{formatRupees(owe)}</span>;
  if (owedToMe > 0) return <span className="numerals text-lg font-extrabold text-pitch">+{formatRupees(owedToMe)}</span>;
  if (holding > 0) return <span className="text-right text-xs font-bold text-muted">Holding<br />{formatRupees(holding)}</span>;
  return <span className="text-sm font-bold text-pitch">Settled</span>;
}
