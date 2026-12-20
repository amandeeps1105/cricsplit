import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar, Chip, EmptyState, GradeBadge, HeroCard, SameNameLine, SectionTitle, TeamBadge } from "@/components/kit";
import { ArrowIcon, CheckIcon, ChevronIcon, ClockIcon, HistoryIcon, PeopleIcon, PlusIcon, WalletIcon } from "@/components/icons";
import { CountUp } from "@/components/CountUp";
import { BrandMark } from "@/components/Brand";
import { HeaderBell } from "@/components/HeaderBell";
import { HideAmounts } from "@/components/HideAmounts";
import { Activity, type ActivityRow } from "./Activity";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile";
import { getAvailability, getCreationAccess, getMyTeams, getSameNameLabels, type Match } from "@/lib/data";
import { WelcomeTour } from "@/components/WelcomeTour";
import { AvailabilityCards } from "@/components/Availability";
import { NewMatchShortcut } from "@/components/NewMatchMenu";
import { InstallCard } from "@/components/InstallCard";
import { Announcement, type AnnouncementData } from "@/components/Announcement";
import { formatRupees } from "@/lib/money/split";
import { GRADE_LABELS } from "@/lib/money/payScore";
import { longDate, todayIST } from "@/lib/format";
import { collectorOf, homeSummary, toMyDues } from "@shared/teams";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };


const MATCH_COLS = "id, team_id, match_date, opponent, venue, status, finalized_at";

/** "Tue 18 Nov" in Indian time. */
function todayLabel() {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date());
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function HomePage() {
  const supabase = await createClient();
  const today = todayIST();
  // Everything in one round: each extra round is another trip to the database.
  const [profile, { data }, { teams, managed }, { data: upcoming }, { data: recent }, access, { data: hold }, { data: claimed }, { data: questionedRows }, { data: notice }, { data: activityRows }, { data: askedRows }, playing] = await Promise.all([
    getMyProfile(supabase),
    supabase.rpc("player_dues"),
    getMyTeams(supabase),
    // A few each way, with who played: a player's card shows only matches he plays in (owner, 7 Dec 2026).
    supabase.from("matches").select(`${MATCH_COLS}, match_participants(player_id)`).gte("match_date", today).order("match_date")
      // Same day: the match made last first (11 Dec 2026: a second match the same day showed the older one).
      .order("created_at", { ascending: false }).limit(10),
    supabase.from("matches").select(`${MATCH_COLS}, match_participants(player_id)`).lt("match_date", today).order("match_date", { ascending: false })
      .order("created_at", { ascending: false }).limit(10),
    getCreationAccess(supabase),
    // A number that left a "give up" debt is on hold for a while.
    supabase.rpc("my_hold"),
    // Payments waiting for approval (kept below for the teams he manages).
    supabase.from("payments").select("team_id").eq("status", "claimed"),
    // Captains: extra costs players have questioned.
    supabase.rpc("my_questioned_adjustments"),
    // The admin's announcement, if one is showing.
    supabase.rpc("current_announcement", { p_place: "home" }),
    // The Activity list (read-only). The bell in the header loads its own count.
    supabase.rpc("my_activity", { p_limit: 6, p_waivers: true }),
    // Teams I've asked to join (W27), still waiting for the captain.
    supabase.rpc("my_join_requests"),
    // Who's playing (W28): open questions in my teams.
    getAvailability(supabase),
  ]);
  const announcement = ((notice ?? []) as AnnouncementData[])[0] ?? null;
  const questioned = (questionedRows ?? []) as { match_id: string; team_name: string; reason: string }[];
  const asked = (askedRows ?? []) as { team_name: string; logo_url: string | null }[];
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

  // If I collect a team's money, a positive position is money I'm holding, not a debt (shared with the app).
  const { rows, owe, myInReview, owing, owedAll, paidAll, settledPct, holding, owedToMe, active } =
    homeSummary(toMyDues(data), teams, profile.id);
  // Owed money: who pays him back, per team (the collector: treasurer, else captain; owner, 10 Dec 2026).
  const owedRows = rows.filter((r) => r.owedToMe > 0 && !r.collects);
  const collectorFor = (teamId: string) => { const t = teams.find((x) => x.id === teamId); return t ? collectorOf(t) : null; };
  const collectorIds = [...new Set(owedRows.map((r) => collectorFor(r.team_id)).filter(Boolean))] as string[];
  // Names come from each team's roster (teammates' profiles aren't readable directly). Usually one team, rarely more.
  const owedTeamIds = [...new Set(owedRows.map((r) => r.team_id))];
  const [rosters, sameName] = await Promise.all([
    Promise.all(owedTeamIds.map((t) => supabase.rpc("team_roster", { p_team: t }))),
    getSameNameLabels(supabase, teams, profile.id),
  ]);
  const collectorNames = new Map(rosters.flatMap(({ data: r }) => ((r ?? []) as { player_id: string; full_name: string }[]))
    .filter((r) => collectorIds.includes(r.player_id)).map((r) => [r.player_id, r.full_name.split(" ")[0]]));
  const payBackLine = owedRows.map((r) => {
    const who = collectorNames.get(collectorFor(r.team_id) ?? "") ?? "The collector";
    return owedRows.length === 1 ? `${who} will pay you back once the others have paid.` : `${who} (${r.team_name})`;
  });
  const payHref = owing.length === 1 ? `/teams/${owing[0].team_id}/pay` : "/payments";

  // Matches he plays in, or any match of a team he runs.
  type WithPlayers = Match & { match_participants: { player_id: string }[] | null };
  const mineOnly = (rows: unknown) => ((rows ?? []) as WithPlayers[])
    .filter((m) => managedIds.has(m.team_id) || (m.match_participants ?? []).some((x) => x.player_id === profile.id));
  const myUpcoming = mineOnly(upcoming);
  const next = (myUpcoming[0] ?? mineOnly(recent)[0]) as Match | undefined;
  const nextTeam = next ? teams.find((t) => t.id === next.team_id) : undefined;
  const isUpcoming = myUpcoming.length > 0;

  // Next match: how many days away (0 = today).
  const daysAway = next && isUpcoming
    ? Math.round((Date.parse(next.match_date) - Date.parse(today)) / 86400000)
    : null;
  const firstName = profile.full_name.split(" ")[0];
  // Shortcuts under the hero card: only the ones that do something for this person.
  const shortcuts = [
    owe > 0 && { href: payHref, label: "Pay", icon: <WalletIcon size={22} /> },
    { href: "/payments", label: "History", icon: <HistoryIcon size={22} /> },
    inReviewTotal > 0 && { href: reviewHref, label: "Approve", icon: <CheckIcon size={22} />, badge: inReviewTotal },
    managed.length > 0 && { href: "/new", label: "New match", icon: <PlusIcon size={22} /> },
    { href: "/teams", label: "Teams", icon: <PeopleIcon size={22} /> },
  ].filter(Boolean).slice(0, 4) as { href: string; label: string; icon: React.ReactNode; badge?: number }[];

  return (
    <>
      {isNew && <WelcomeTour />}
      <header className="sky pb-24">
        <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex min-h-12 items-center justify-between gap-3">
            {/* At very large text the wordmark gives way, so the bell and profile ring never push the page sideways. */}
            <span className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold tracking-tight">
              <BrandMark size={24} variant="glyph" /> <span className="truncate">CricSplit</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <HeaderBell />
              <Link href="/profile" aria-label={`Your profile. Form: ${profile.pay_grade ? GRADE_LABELS[profile.pay_grade] : "new, no history yet"}. ${settledPct}% settled`} className="relative grid h-12 w-12 place-items-center rounded-full transition active:scale-95"
                style={{ background: `conic-gradient(var(--color-pitch) 0 ${settledPct}%, var(--color-line) ${settledPct}% 100%)` }}>
                <span className="grid h-[2.6rem] w-[2.6rem] place-items-center rounded-full bg-chalk">
                  <Avatar name={profile.full_name} src={profile.avatar_url} size={36} />
                </span>
                <span className="absolute -bottom-1 -right-1 rounded-full ring-2 ring-chalk">
                  <GradeBadge grade={profile.pay_grade} size={20} />
                </span>
              </Link>
            </span>
          </div>
          <p className="label-mono mt-4 text-ink/70">{todayLabel()}</p>
          <h1 className="mt-1 break-words font-display text-[min(1.9rem,10vw)] font-semibold leading-[1.08] tracking-tight">
            {greeting()},<br /><span className="font-light">{firstName}</span>
          </h1>
        </div>
      </header>
      <main className={ui.pageHero}>
        <HeroCard live>
          <div className="flex items-center justify-between gap-3">
            <p className="label-mono text-muted">{owe > 0 ? "You owe" : "You owe nothing"}{owing.length > 1 ? ` · ${owing.length} teams` : ""}</p>
            <HideAmounts />
          </div>
          <p className={`private mt-2 text-[3.1rem] ${owe > 0 ? "text-ink" : "text-pitch"}`}>
            <CountUp paise={owe} />
          </p>
          {owing.length > 1 && (
            <>
              <div className="mt-4 flex h-1.5 gap-1" aria-hidden>
                {owing.map((t, i) => (
                  <i key={t.team_id} className="rounded-full" style={{ flex: t.owe, background: SPLIT_COLOURS[i % SPLIT_COLOURS.length] }} />
                ))}
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                {owing.slice(0, 3).map((t, i) => (
                  <li key={t.team_id} className="flex items-center gap-1.5">
                    <i aria-hidden className="h-2 w-2 rounded-full" style={{ background: SPLIT_COLOURS[i % SPLIT_COLOURS.length] }} />
                    <span>{t.team_name}{sameName.has(t.team_id) && ` (${sameName.get(t.team_id)!.text})`} <b className="numerals private font-semibold text-ink">{formatRupees(t.owe)}</b></span>
                  </li>
                ))}
                {owing.length > 3 && <li>and {owing.length - 3} more</li>}
              </ul>
            </>
          )}
          {owedAll > 0 && (
            <>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={settledPct} aria-valuemin={0} aria-valuemax={100} aria-label="Settled">
                <div className="h-full rounded-full bg-white" style={{ width: `${settledPct}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-xs font-medium capitalize text-muted">
                <span><span className="private">{formatRupees(paidAll)}</span> paid so far</span>
                <span>{settledPct}% settled</span>
              </div>
            </>
          )}
          {myInReview > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-gold-soft px-3 py-2 text-sm font-medium text-gold-ink">
              <ClockIcon size={16} className="mt-0.5 shrink-0" />
              <span><span className="private">{formatRupees(myInReview)}</span> you&apos;ve paid is In Review. Your payment time is locked.</span>
            </p>
          )}
          {(holding > 0 || owedToMe > 0) && (
            <p className="mt-3 rounded-2xl bg-turf px-3 py-2 text-sm font-medium text-pitch">
              {holding > 0 && <>You&apos;re holding <span className="private">{formatRupees(holding)}</span> of team money. </>}
              {owedToMe > 0 && <>Your teams owe you <span className="private">{formatRupees(owedToMe)}</span>.</>}
              {payBackLine.length === 1 && <> {payBackLine[0]}</>}
              {payBackLine.length > 1 && <> Each team&apos;s collector pays you back: {payBackLine.join(", ")}.</>}
            </p>
          )}
          <div className="obs-rule mt-4" />
          {owe > 0 ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="min-w-0 text-[13px] text-muted">
                <span className="block truncate">{owing.length === 1 ? `To ${owing[0].team_name}` : "All teams in one go"}</span>
                {owing.length === 1 && <SameNameLine label={sameName.get(owing[0].team_id)} />}
              </span>
              {/* Owner, 16 Dec 2026: what's In Review is already sent, so the button asks only for the rest,
                  and with everything In Review it rests as "In Review" instead of asking him to pay again. */}
              {owe - myInReview > 0 ? (
                <Link href={payHref}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-cta px-5 text-[15px] font-semibold text-cta-ink shadow-[0_8px_18px_-10px_rgb(0_0_0/0.6)] transition active:scale-[0.97]">
                  Pay <span className="private">{formatRupees(owe - myInReview)}</span> now <ArrowIcon size={16} strokeWidth={2.2} />
                </Link>
              ) : (
                <span aria-disabled="true" data-testid="home-in-review"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-5 text-[15px] font-semibold text-muted">
                  <ClockIcon size={16} /> In Review
                </span>
              )}
            </div>
          ) : (
            <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-pitch"><CheckIcon size={16} strokeWidth={2.4} /> All square. Nothing to pay.</p>
          )}
        </HeroCard>

        {shortcuts.length > 1 && (
          <nav aria-label="Shortcuts" className="mt-5 flex justify-around gap-2 text-center">
            {shortcuts.map((q) => {
              const cls = "flex w-[4.5rem] flex-col items-center gap-2 text-[12.5px] font-semibold text-muted transition active:scale-95";
              const body = <>
                <span className="relative grid h-14 w-14 place-items-center rounded-3xl border border-line bg-card text-ink shadow-[0_8px_18px_-14px_rgb(16_24_40/0.5)]">
                  {q.icon}
                  {q.badge ? <b className="numerals absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-ball px-1 text-[11px] font-bold text-white ring-2 ring-chalk">{q.badge}</b> : null}
                </span>
                {q.label}
              </>;
              // New match opens the same menu as the + in the bottom bar.
              return q.href === "/new"
                ? <NewMatchShortcut key={q.label} className={cls}>{body}</NewMatchShortcut>
                : <Link key={q.label} href={q.href} className={cls}>{body}</Link>;
            })}
          </nav>
        )}

        <Announcement data={announcement && { id: announcement.id, title: announcement.title, body: announcement.body }} className="mt-5" />

        {playing.length > 0 && <div className="mt-4"><AvailabilityCards rows={playing} showTeam /></div>}

        {inReviewTotal > 0 && (
          <Link href={reviewHref}
            className="mt-4 flex items-center gap-3 rounded-3xl border border-gold-line bg-gold-soft px-4 py-3.5 transition active:scale-[0.99]">
            <span className="numerals grid h-9 min-w-9 place-items-center rounded-full bg-ball px-2 text-base font-bold text-white">{inReviewTotal}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold capitalize text-gold-ink">Payments In Review</span>
              <span className="block text-sm text-gold-ink">Check your account and approve, or mark not received.</span>
            </span>
            <ChevronIcon size={18} className="text-gold-ink" />
          </Link>
        )}

        <InstallCard />

        {questioned.length > 0 && (
          <Link href={`/matches/${questioned[0].match_id}`}
            className="mt-4 flex items-center gap-3 rounded-3xl border border-gold-line bg-gold-soft px-4 py-3.5 transition active:scale-[0.99]">
            <span className="numerals grid h-9 min-w-9 place-items-center rounded-full bg-ball px-2 text-base font-bold text-white">{questioned.length}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-gold-ink">Extra cost questioned</span>
              <span className="block truncate text-sm text-gold-ink">{questioned[0].team_name}: {questioned[0].reason}. Answer, correct or cancel it.</span>
            </span>
            <ChevronIcon size={18} className="text-gold-ink" />
          </Link>
        )}

        {next && nextTeam && (
          <>
            <SectionTitle action={<Link href={`/teams/${next.team_id}`} className="text-sm font-semibold text-muted">All matches</Link>}>
              {isUpcoming ? "Next match" : "Last match"}
            </SectionTitle>
            <Link href={`/matches/${next.id}`}
              className={`${ui.card} flex items-center gap-3.5 p-3.5 transition active:scale-[0.99]`}>
              <DateTile iso={next.match_date} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{nextTeam.name} vs {next.opponent ?? "Opponent"}</span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">{longDate(next.match_date)}{next.venue ? `, ${next.venue}` : ""}</span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {next.status === "draft" && <Chip tone="gold">{isUpcoming ? "Draft" : "Costs not finalized yet"}</Chip>}
                  {daysAway !== null && <Chip>{daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : `In ${daysAway} days`}</Chip>}
                </span>
              </span>
              <ChevronIcon size={18} className="text-muted" />
            </Link>
          </>
        )}

        <Activity rows={((activityRows ?? []) as ActivityRow[]).map((r) => ({ ...r, amount_paise: Number(r.amount_paise) }))} />

        <SectionTitle
          action={(access.canCreateTeam || access.canAskForTeam) && (
            <Link href="/teams/new" className={ui.buttonSmall}><PlusIcon size={16} /> {access.canAskForTeam ? "Start a team" : "New team"}</Link>
          )}
        >
          My teams
        </SectionTitle>
        {asked.length > 0 && (
          <ul className={`${ui.card} mb-3 divide-y divide-line px-4`} aria-label="Waiting to join">
            {asked.map((a, i) => (
              <li key={i} className="flex min-h-[4.25rem] items-center gap-3 py-3">
                <TeamBadge name={a.team_name} size={42} logoUrl={a.logo_url} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.team_name}</span>
                  <span className="block text-sm text-muted">Waiting for the captain to let you in</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {active.length === 0 && asked.length > 0 ? null : active.length === 0 ? (
          <EmptyState title="No teams yet">
            {access.canCreateTeam
              ? "Captains: create your team and add your squad. Players: your team appears here once your captain adds your number, or lets you in from a join link."
              : access.canAskForTeam
              ? "Your team appears here once your captain adds your number, or lets you in from a join link. Captains: tap Start a team to ask for yours."
              : "Your team appears here once your captain adds your number, or lets you in from a join link."}
          </EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line px-4`}>
            {active.map((t) => (
              <li key={t.team_id}>
                <Link href={`/teams/${t.team_id}`}
                  className="flex min-h-[4.25rem] items-center gap-3 py-3 transition active:opacity-70">
                  <TeamBadge name={t.team_name} size={42} logoUrl={teams.find((x) => x.id === t.team_id)?.logo_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.team_name}</span>
                    <SameNameLine label={sameName.get(t.team_id)} />
                    <span className="mt-1 flex gap-1.5">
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

/** Colours for each team's slice of what you owe, on the dark card. */
const SPLIT_COLOURS = ["#ff8fb8", "#7febc4", "#ffc978", "#8faeff", "#c79bff"];

/** A match date as a small calendar tile: SAT / 22 / NOV. */
function DateTile({ iso }: { iso: string }) {
  const d = new Date(iso + "T00:00:00");
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", o).format(d);
  return (
    <span aria-hidden className="flex h-[4.25rem] w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-cta text-cta-ink">
      <span className="label-mono text-[10px] opacity-70">{part({ weekday: "short" })}</span>
      <span className="numerals text-[1.9rem] font-normal leading-none">{part({ day: "numeric" })}</span>
      <span className="label-mono text-[10px] opacity-70">{part({ month: "short" })}</span>
    </span>
  );
}

function TeamAmount({ owe, owedToMe, holding }: { owe: number; owedToMe: number; holding: number }) {
  if (owe > 0) return <span className="numerals text-[17px] font-semibold text-owe">{formatRupees(owe)}</span>;
  if (owedToMe > 0) return <span className="numerals text-[17px] font-semibold text-pitch">+{formatRupees(owedToMe)}</span>;
  if (holding > 0) return <span className="text-right text-xs font-semibold text-muted">Holding<br />{formatRupees(holding)}</span>;
  return <Chip tone="green">Settled</Chip>;
}
