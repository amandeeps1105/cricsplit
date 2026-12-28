import type { Metadata } from "next";
import Link from "next/link";
import { onlyTeams } from "@shared/batches";
import { redirect } from "next/navigation";
import { Chip, EmptyState, GradeBadge, SameNameLine, SectionTitle, TeamBadge } from "@/components/kit";
import { ArrowIcon, CheckIcon, ChevronIcon, ClockIcon } from "@/components/icons";
import { PhotoAmount } from "@/components/GroundHead";
import { BrandMark } from "@/components/Brand";
import { BendGlass } from "@/components/BendGlass";
import { Ground, GroundSheet } from "@/components/Ground";
import { GroundPreload } from "@/components/GroundPreload";
import { dateParts, TeamMark, Ticket, TicketStub } from "@/components/Ticket";
import { Notice } from "@/components/Notice";
import { HeaderBell } from "@/components/HeaderBell";
import { HideAmounts } from "@/components/HideAmounts";
import { Activity, type ActivityRow } from "./Activity";
import { RemindButton } from "./RemindButton";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile";
import { getAvailability, getCreationAccess, getMatchProgress, getMyTeams, getSameNameLabels, getTeamDues, type Match, type MatchProgress } from "@/lib/data";
import { WelcomeTour } from "@/components/WelcomeTour";
import { AvailabilityCards } from "@/components/Availability";
import { InstallCard } from "@/components/InstallCard";
import { Announcement, type AnnouncementData } from "@/components/Announcement";
import { formatRupees } from "@/lib/money/split";
import { GRADE_LABELS } from "@/lib/money/payScore";
import { dayAndWeekday, homeGreeting, shortDate, todayIST } from "@/lib/format";
import { collectorOf, collectSummary, homeSummary, isScheduled, ROLE_LABEL, toMyDues } from "@shared/teams";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };


const MATCH_COLS = "id, team_id, match_date, opponent, venue, status, finalized_at";

type WithPlayers = Match & { match_participants: { player_id: string }[] | null };
type RosterName = { player_id: string; full_name: string; member_status: "active" | "removed" };

/** Initials on the glass profile button. */
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Today", "Tomorrow", "In 5 days". */
const whenText = (days: number) => (days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`);

const MAIN_BUTTON = ui.photoButton;
const GLASS_BUTTON = ui.photoGlass;

export default async function HomePage() {
  const supabase = await createClient();
  const today = todayIST();
  // Everything starts at once; what depends on my teams or my last match follows on its own, without holding up the rest.
  const teamsAsked = getMyTeams(supabase);
  // Who plays in these few matches. Asked afterwards: with the list itself, the database reads every match's players (28 Dec 2026).
  const withPlayers = async (list: Match[]): Promise<WithPlayers[]> => {
    if (list.length === 0) return [];
    const { data } = await supabase.from("match_participants").select("match_id, player_id").in("match_id", list.map((m) => m.id));
    const rows = (data ?? []) as { match_id: string; player_id: string }[];
    return list.map((m) => ({ ...m, match_participants: rows.filter((p) => p.match_id === m.id) }));
  };
  const teamIds = teamsAsked.then(({ teams }) => teams.map((t) => t.id));
  const duesAsked = (async () => (await supabase.rpc("player_dues")).data)();
  const recentAsked = (async () => {
    const { data } = await onlyTeams(supabase.from("matches").select(MATCH_COLS), await teamIds).lte("match_date", today)
      .order("match_date", { ascending: false }).order("created_at", { ascending: false }).limit(10);
    return withPlayers(((data ?? []) as Match[]).filter((m) => !isScheduled(m, today)));
  })();
  // Team by team: how much of each match is paid (asked once per team).
  const progressAsked = new Map<string, Promise<Map<string, MatchProgress>>>();
  const progressOf = (teamId: string) => {
    if (!progressAsked.has(teamId)) progressAsked.set(teamId, getMatchProgress(supabase, teamId));
    return progressAsked.get(teamId)!;
  };
  // Matches he plays in, or any match of a team he runs: a player's card shows only matches he plays in (owner, 7 Dec 2026).
  const mineOnly = (rows: unknown, me: string | null, managedIds: Set<string>) => ((rows ?? []) as WithPlayers[])
    .filter((m) => managedIds.has(m.team_id) || (m.match_participants ?? []).some((x) => x.player_id === me));

  const [profile, dues, { teams, managed }, upcoming, recent, access, { data: hold }, { data: claimed }, { data: questionedRows }, { data: notice }, { data: activityRows }, { data: askedRows }, playing,
    collecting, rosters, sameName, lastProgress, owingProgress] = await Promise.all([
    getMyProfile(supabase),
    duesAsked,
    teamsAsked,
    teamIds.then((ids) => onlyTeams(supabase.from("matches").select(MATCH_COLS), ids).gte("match_date", today).order("match_date")
      // Same day: the match made last first (11 Dec 2026: a second match the same day showed the older one).
      .order("created_at", { ascending: false }).limit(10).then((r) => withPlayers((r.data ?? []) as Match[]))),
    recentAsked,
    getCreationAccess(supabase),
    // A number that left a "give up" debt is on hold for a while.
    supabase.rpc("my_hold"),
    // Payments waiting for approval (kept below for the teams he manages).
    teamsAsked.then(({ managed }) => onlyTeams(supabase.from("payments").select("team_id"), managed.map((t) => t.id)).eq("status", "claimed")),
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
    // Captains and treasurers: what each team's players still owe, as on the team page.
    teamsAsked.then(({ managed }) => Promise.all(managed.map(async (t) => ({ team: t, ...collectSummary(await getTeamDues(supabase, t.id), collectorOf(t)) })))),
    // How many players and who collects, for the first few teams, and for any team that owes him (who pays him back).
    // Names come from each team's roster (teammates' profiles aren't readable directly).
    Promise.all([teamsAsked, duesAsked]).then(async ([{ me, teams }, dues]) => {
      const { active, rows } = homeSummary(toMyDues(dues), teams, me);
      const ids = [...new Set([...active.slice(0, 4), ...rows.filter((r) => r.owedToMe > 0 && !r.collects)].map((r) => r.team_id))];
      return new Map(await Promise.all(ids.map(async (id) =>
        [id, ((await supabase.rpc("team_roster", { p_team: id })).data ?? []) as RosterName[]] as const)));
    }),
    teamsAsked.then(({ me, teams }) => getSameNameLabels(supabase, teams, me)),
    // The last match: his share, and how many have paid.
    Promise.all([teamsAsked, recentAsked]).then(async ([{ me, managed }, recent]) => {
      const m = mineOnly(recent, me, new Set(managed.map((t) => t.id)))[0];
      return m?.status === "finalized" ? (await progressOf(m.team_id)).get(m.id) : undefined;
    }),
    // Which match(es) each debt is for (the first few teams).
    Promise.all([teamsAsked, duesAsked]).then(([{ me, teams }, dues]) => {
      const { owing } = homeSummary(toMyDues(dues), teams, me);
      return Promise.all(owing.slice(0, 4).map(async (t) => [t.team_id, await progressOf(t.team_id)] as const)).then((l) => new Map(l));
    }),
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
  const { rows, owe, myInReview, owing, owedAll, settledAll, settledPct, holding, active } =
    homeSummary(toMyDues(dues), teams, profile.id);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  // Two teams with the same name say whose they are (W31).
  const named = (id: string, name: string) => `${name}${sameName.has(id) ? ` (${sameName.get(id)!.text})` : ""}`;
  const squadOf = (id: string) => (rosters.get(id) ?? []).filter((r) => r.member_status === "active").length;
  const collectorName = (id: string) => {
    const t = teamById.get(id);
    return t ? rosters.get(id)?.find((r) => r.player_id === collectorOf(t))?.full_name.split(" ")[0] ?? null : null;
  };
  // Owed money: who pays him back, per team (the collector: treasurer, else captain; owner, 10 Dec 2026).
  const owedRows = rows.filter((r) => r.owedToMe > 0 && !r.collects);
  const holdingRows = rows.filter((r) => r.holding > 0);
  const collectorOwed = rows.filter((r) => r.owedToMe > 0 && r.collects);
  const payHref = owing.length === 1 ? `/teams/${owing[0].team_id}/pay` : "/payments";
  // What's In Review is already sent, so Pay asks only for the rest (owner, 16 Dec 2026).
  const leftToPay = owe - myInReview;
  const allInReview = owe > 0 && leftToPay <= 0;

  // What the players of the teams he runs still owe.
  const toRemind = collecting.filter((c) => c.toCollect > 0);
  const toCollect = toRemind.reduce((s, c) => s + c.toCollect, 0);
  const yetToPay = toRemind.reduce((s, c) => s + c.owing.length, 0);
  /** Something to collect: Home opens on what his players owe. Otherwise on his own position. */
  const captainView = toCollect > 0;

  const next = mineOnly(upcoming, profile.id, managedIds).find((m) => isScheduled(m, today));
  const last = mineOnly(recent, profile.id, managedIds)[0];
  const daysTo = (m: Match) => Math.round((Date.parse(m.match_date) - Date.parse(today)) / 86400000);
  const firstName = profile.full_name.split(" ")[0];
  const greeting = homeGreeting();

  // Which match(es) the debt is for, when it's one team: "Office XI, for the Infosys match".
  const unpaidIn = (teamId: string) => [...(owingProgress.get(teamId) ?? [])].filter(([, p]) => (p.my_left_paise ?? 0) > 0).map(([id]) => id);
  const matchOf = (id: string) => recent.find((m) => m.id === id);
  const owedMatches = owing.length === 1 ? unpaidIn(owing[0].team_id) : [];
  const owedMatch = owedMatches.length === 1 ? matchOf(owedMatches[0]) : undefined;
  const owedFor = (teamId: string) => {
    const ids = unpaidIn(teamId);
    const m = ids.length === 1 ? matchOf(ids[0]) : undefined;
    return m ? `${m.opponent ? `vs ${m.opponent}, ` : ""}${shortDate(m.match_date)}` : ids.length > 1 ? `${ids.length} matches` : "Tap to pay";
  };
  const whyHref = owing.length > 1 ? "/payments" : owedMatches.length === 1 ? `/matches/${owedMatches[0]}` : owing.length === 1 ? `/teams/${owing[0].team_id}` : "/payments";

  const hero = captainView
    ? { label: "Your players owe", amount: toCollect,
        sub: `${toRemind.length === 1 ? named(toRemind[0].team.id, toRemind[0].team.name) : plural(toRemind.length, "team")}, ${plural(yetToPay, "player")} yet to pay` }
    : allInReview
      ? { label: "Your payment is In Review", amount: owe, sub: "Your payment time is locked." }
      : owe > 0
        ? { label: "You owe", amount: owe,
            sub: owing.length > 1 ? `${owing.length} teams`
              : `${named(owing[0].team_id, owing[0].team_name)}${owedMatch?.opponent ? `, for the ${owedMatch.opponent} match` : owedMatches.length > 1 ? `, for ${owedMatches.length} matches` : ""}` }
        : { label: "You owe nothing", amount: 0, sub: "All square. Nothing to pay." };

  // The scoreboard strip: up to three facts. Nothing scheduled: no match there (owner, 24 Dec 2026).
  const form = { label: "Your Form", value: profile.pay_grade ?? "New", href: "/profile#form" };
  const nextFact = next ? { label: "Next Match", value: whenText(daysTo(next)), href: `/matches/${next.id}` } : null;
  const facts = (captainView
    ? [
        { label: "To Approve", value: inReviewTotal > 0 ? plural(inReviewTotal, "payment") : "None", href: reviewHref },
        nextFact,
        owe > 0 ? { label: "You Owe", value: formatRupees(owe), href: payHref, money: true }
          : holding > 0 ? { label: "You Hold", value: formatRupees(holding), href: holdingRows.length === 1 ? `/teams/${holdingRows[0].team_id}/payments` : "/payments", money: true }
          : form,
      ]
    : [
        nextFact,
        form,
        last && lastProgress && lastProgress.players_due > 0
          ? { label: last.opponent ? `vs ${last.opponent}` : "Last Match", value: `${lastProgress.players_paid} of ${lastProgress.players_due} paid`, href: `/matches/${last.id}` } : null,
      ]).filter(Boolean) as { label: string; value: string; href: string; money?: boolean }[];

  // One clear main button, and one quieter one beside it.
  const approve = inReviewTotal > 0 && (
    <Link href={reviewHref} className={MAIN_BUTTON}>Approve {plural(inReviewTotal, "payment")}</Link>
  );
  const pay = leftToPay > 0 && (
    <Link href={payHref} className={MAIN_BUTTON} data-testid="home-pay">
      <span>Pay <span className="private">{formatRupees(leftToPay)}</span></span> <ArrowIcon size={20} />
    </Link>
  );
  const remindTeams = toRemind.map((c) => ({ id: c.team.id, name: c.team.name, logo_url: c.team.logo_url, owing: c.owing.length, label: sameName.get(c.team.id)?.text }));
  const glassLink = (href: string, label: string, wide = false) => (
    <Link href={href} className={`${GLASS_BUTTON} ${wide ? "flex-1" : ""}`}><BendGlass className="glass-button rounded-full" /><span className="relative">{label}</span></Link>
  );
  const buttons = captainView
    ? approve || pay
      ? <>{approve || pay}<RemindButton teams={remindTeams} className={GLASS_BUTTON} glass /></>
      : <RemindButton teams={remindTeams} className={MAIN_BUTTON} />
    : owe > 0
      ? <>
          {pay || (
            <span aria-disabled="true" data-testid="home-in-review" className={`${GLASS_BUTTON} flex-1 gap-2`}>
              <BendGlass className="glass-button rounded-full" /><ClockIcon size={18} className="relative" /> <span className="relative">In Review</span>
            </span>
          )}
          {glassLink(whyHref, "See why")}
        </>
      // Nothing to pay or approve: a captain has the + in the bottom bar for a new match (owner, 24 Dec 2026).
      : approve || (managed.length === 0 && active.length > 0 && glassLink("/payments", "Your payments", true));

  // Money between him and his teams, team by team. One team he owes is already the big amount above.
  const showOwing = owing.length > 0 && (captainView || owing.length > 1);
  const moneyRows = [
    ...owedRows.map((r) => ({ id: `back-${r.team_id}`, team: r, href: `/teams/${r.team_id}`, amount: r.owedToMe, title: "owes you",
      sub: `${collectorName(r.team_id) ?? "The collector"} will pay you back once the others have paid.` })),
    ...collectorOwed.map((r) => ({ id: `self-${r.team_id}`, team: r, href: `/teams/${r.team_id}`, amount: r.owedToMe, title: "owes you",
      sub: "You collect this team's money. It's covered as players pay." })),
    ...(showOwing ? owing.map((r) => ({ id: `owe-${r.team_id}`, team: r, href: `/teams/${r.team_id}/pay`, amount: r.owe, title: "you owe",
      sub: `${owedFor(r.team_id)}${r.pending > 0 ? `. ${formatRupees(r.pending)} In Review` : ""}` })) : []),
    ...holdingRows.map((r) => ({ id: `hold-${r.team_id}`, team: r, href: `/teams/${r.team_id}/payments`, amount: r.holding, title: "you hold",
      sub: "You're holding this team's money." })),
  ];
  const moneyTitle = owedRows.length + collectorOwed.length > 0 ? "Money Back to You" : showOwing ? "What You Owe" : "Team Money";

  const matchTicket = (m: WithPlayers, isNext: boolean) => {
    const p = isNext ? undefined : lastProgress;
    const runs = managedIds.has(m.team_id);
    const team = teamById.get(m.team_id);
    const collects = !!team && collectorOf(team) === profile.id;
    const share = p?.my_share_paise ?? 0;
    const played = (m.match_participants ?? []).length;
    const paid = <span className="inline-flex items-center gap-1">Paid <span className="grid h-[15px] w-[15px] place-items-center rounded-full bg-white text-accent-2"><CheckIcon size={11} strokeWidth={3.2} /></span></span>;
    const status = m.status === "draft"
      ? isNext ? (runs ? "Draft, not shared yet" : "Costs come later.") : "Costs not finalized yet"
      : null;
    return (
      <Link href={`/matches/${m.id}`} className="block transition active:scale-[0.99]" data-testid={isNext ? "next-match" : "last-match"}>
        <Ticket className={isNext ? "ticket-team" : "ticket-bat"} mark={isNext && <TeamMark name={team?.name ?? "Your team"} logoUrl={team?.logo_url} />}
          title={<>{team?.name ?? "Your team"} <span className="text-base text-muted">vs</span> {m.opponent ?? "Opponent"}</>}
          stub={!isNext && share > 0
            ? <TicketStub amount top="Your share" main={<span className="private">{formatRupees(share)}</span>}
                bottom={collects ? `${p!.players_paid} of ${p!.players_due} paid` : (p!.my_left_paise ?? 0) <= 0 ? paid : p!.my_in_review ? "In Review" : "Not paid"} />
            : <TicketStub {...dateParts(m.match_date)} />}>
          {m.venue && <span className="block break-words">{m.venue}</span>}
          <span className="block">{dayAndWeekday(m.match_date)}</span>
          {isNext && <span className="block">{whenText(daysTo(m))}{status ? `. ${status}` : ""}</span>}
          {!isNext && played > 0 && <span className="block">Players : {played}</span>}
          {!isNext && status && <span className="block">{status}</span>}
        </Ticket>
      </Link>
    );
  };
  const allMatches = (m: Match) => <Link href={`/teams/${m.team_id}`} className="text-[15px] font-[550] text-muted">All Matches</Link>;
  // The captain's Home keeps to what's next; his last match shows when nothing is coming up.
  const showLast = !!last && (!captainView || !next);

  return (
    <>
      {isNew && <WelcomeTour />}
      <GroundPreload photo="stadium" />
      <Ground photo="stadium" height={141.54} room={132} sky className="ground-soft" top={<>
        <header className="mx-auto w-full max-w-lg px-4 pt-[max(1.125rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex min-h-[2.875rem] items-center justify-between gap-3">
            {/* At very large text the wordmark gives way, so the bell and profile button never push the page sideways. */}
            <span className="flex min-w-0 items-center gap-[7px] font-display text-lg font-[650] !tracking-[-0.02em]">
              <BrandMark size={36} variant="glyph" className="-m-1.5 shrink-0" />
              {/* The date sits under the name, in a row that's there anyway, so it takes nothing from the ground (owner, 25 Dec 2026). */}
              <span className="min-w-0 leading-tight">
                <span className="block truncate">CricSplit</span>
                <span className="block truncate font-sans text-[13px] font-medium !tracking-normal text-ink/80" data-testid="home-date">{greeting.date}</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2.5">
              <HeaderBell />
              <Link href="/profile" aria-label={`Your profile. Form: ${profile.pay_grade ? GRADE_LABELS[profile.pay_grade] : "new, no history yet"}. ${settledPct}% settled`}
                className="sky-btn relative text-sm font-[650]">
                {profile.avatar_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={profile.avatar_url} alt="" width={40} height={40} decoding="async" className="h-10 w-10 rounded-full object-cover" />
                  : <span aria-hidden>{initialsOf(profile.full_name)}</span>}
                {profile.pay_grade && <span className="absolute -right-0.5 -top-0.5 [&>span]:!text-[11px]"><GradeBadge grade={profile.pay_grade} size={20} /></span>}
              </Link>
            </span>
          </div>
          <div className="home-hero px-1.5 pt-1.5">
            {/* The photo slides down with the extra line, so the floodlights stay clear (`ground-soft` fades its top edge). */}
            <h1 className="min-w-0 break-words font-display text-lg font-light leading-tight !tracking-[-0.02em]">
              {greeting.hello}, <span className="mb-0.5 block text-[29px] font-[650] leading-[1.12] !tracking-[-0.035em]">{firstName}</span>
            </h1>
            {/* Above the amount, which would otherwise cover the lower half of the eye button. */}
            <div className="relative z-10 -mb-1.5 flex items-center gap-0.5">
              <p className="min-w-0 break-words text-[15px] font-medium leading-snug text-ink/80" data-testid="home-label">{hero.label}</p>
              <HideAmounts />
            </div>
            <PhotoAmount paise={hero.amount} className="private" testId="home-amount" />
            <p className="mt-0.5 break-words text-base font-medium leading-snug text-ink/85">{hero.sub}</p>
          </div>
        </header>
        <div aria-hidden className="h-[calc(var(--u)*90-190px)] shrink-0" />
        <div className="mx-auto w-full max-w-lg px-4 pb-[1.125rem] sm:px-6">
          <nav aria-label="At a glance" className="board"><Steady>
            <BendGlass className="glass-strong rounded-[1.5rem]" />
            {facts.map((f) => (
              <Link key={f.label} href={f.href}><small>{f.label}</small><b className={`numerals ${f.money ? "private" : ""}`}>{f.value}</b></Link>
            ))}
          </Steady></nav>
          {buttons && <div className="mt-3 flex gap-2.5" data-testid="home-actions"><Steady>{buttons}</Steady></div>}
        </div>
      </>}>
      <GroundSheet grass>
          <PageMain className="mx-auto w-full max-w-lg px-4 sm:px-6 [&>*:first-child]:mt-0">
            <Announcement data={announcement && { id: announcement.id, title: announcement.title, body: announcement.body }} className="mb-3" />

            {playing.length > 0 && <div className="mb-3"><AvailabilityCards rows={playing} showTeam /></div>}

            {myInReview > 0 && !allInReview && (
              <p className={`${ui.card} mb-3 flex items-center gap-3 px-4 py-3.5 text-[15px]`}>
                <span className="icon-tile"><ClockIcon size={20} /></span>
                <span className="min-w-0"><span className="private font-semibold">{formatRupees(myInReview)}</span> you&apos;ve paid is In Review. Your payment time is locked.</span>
              </p>
            )}

            {inReviewTotal > 0 && (
              <Notice href={reviewHref} count={inReviewTotal} title={inReviewTotal === 1 ? "Payment In Review" : "Payments In Review"}>
                Check your account and approve, or mark not received.
              </Notice>
            )}

            {questioned.length > 0 && (
              <Notice href={`/matches/${questioned[0].match_id}`} count={questioned.length} title="Extra cost questioned">
                {questioned[0].team_name}: {questioned[0].reason}. Answer, correct or cancel it.
              </Notice>
            )}

            <InstallCard />

            {next && <><SectionTitle action={allMatches(next)}>Next match</SectionTitle>{matchTicket(next, true)}</>}
            {showLast && <><SectionTitle action={!next && allMatches(last)}>Last match</SectionTitle>{matchTicket(last, false)}</>}

            {moneyRows.length > 0 && (
              <>
                <SectionTitle><span className="normal-case">{moneyTitle}</span></SectionTitle>
                <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} data-testid="home-money"><Steady>
                  {moneyRows.map((r) => (
                    <li key={r.id}>
                      <Link href={r.href} className="flex min-h-[4.25rem] items-center gap-3 py-3.5 transition active:opacity-70">
                        <TeamBadge name={r.team.team_name} size={46} logoUrl={teamById.get(r.team.team_id)?.logo_url} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold">
                            {r.title === "you owe" && "You owe "}{r.title === "you hold" && "You hold money for "}
                            <span>{named(r.team.team_id, r.team.team_name)}</span>{r.title === "owes you" && " owes you"}
                          </span>
                          <span className="block text-sm text-muted">{r.sub}</span>
                        </span>
                        <span className="numerals private shrink-0 text-[19px] font-medium">{formatRupees(r.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </Steady></ul>
              </>
            )}

            <Activity rows={((activityRows ?? []) as ActivityRow[]).map((r) => ({ ...r, amount_paise: Number(r.amount_paise) }))} />
            {owedAll > 0 && (
              <div className="mt-3 px-1.5" data-testid="settled">
                <div className="h-[5px] overflow-hidden rounded-full bg-stub" role="progressbar" aria-valuenow={settledPct} aria-valuemin={0} aria-valuemax={100} aria-label="Settled">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${settledPct}%` }} />
                </div>
                <p className="mt-2 flex justify-between gap-3 text-sm text-muted">
                  <span><span className="private">{formatRupees(settledAll)}</span> of <span className="private">{formatRupees(owedAll)}</span> settled</span>
                  <span>{settledPct}%</span>
                </p>
              </div>
            )}

            <SectionTitle
              action={(access.canCreateTeam || access.canAskForTeam) && (
                <Link href="/teams/new" className="text-[15px] font-[550] capitalize text-muted">{access.canAskForTeam ? "Start a team" : "New team"}</Link>
              )}
            >
              My teams
            </SectionTitle>
            {asked.length > 0 && (
              <ul className={`${ui.card} mb-3 divide-y divide-line px-[1.125rem]`} aria-label="Waiting to join"><Steady>
                {asked.map((a, i) => (
                  <li key={i} className="flex min-h-[4.25rem] items-center gap-3 py-3.5">
                    <TeamBadge name={a.team_name} size={46} logoUrl={a.logo_url} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold">{a.team_name}</span>
                      <span className="block text-sm text-muted">Waiting for the captain to let you in</span>
                    </span>
                  </li>
                ))}
              </Steady></ul>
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
              <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}>
                <Steady>{active.map((t) => {
                  const squad = squadOf(t.team_id);
                  const collector = t.role === "player" ? collectorName(t.team_id) : null;
                  const line = t.role === "player" && collector
                    ? `${squad ? `${plural(squad, "player")}. ` : ""}${collector} collects.`
                    : [ROLE_LABEL[t.role], squad ? plural(squad, "player") : null].filter(Boolean).join(", ");
                  return (
                    <li key={t.team_id}>
                      <Link href={`/teams/${t.team_id}`} className="flex min-h-[4.25rem] items-center gap-3 py-3.5 transition active:opacity-70">
                        <TeamBadge name={t.team_name} size={46} logoUrl={teamById.get(t.team_id)?.logo_url} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold">{t.team_name}</span>
                          <SameNameLine label={sameName.get(t.team_id)} />
                          <span className="block text-sm text-muted">{line}</span>
                          {t.pending > 0 && <span className="mt-1 flex"><Chip><span><span className="private">{formatRupees(t.pending)}</span> awaiting confirmation</span></Chip></span>}
                        </span>
                        <TeamAmount owe={t.owe} owedToMe={t.owedToMe} holding={t.holding} />
                        <ChevronIcon size={18} className="shrink-0 text-muted" />
                      </Link>
                    </li>
                  );
                })}
              </Steady></ul>
            )}
          </PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}

function TeamAmount({ owe, owedToMe, holding }: { owe: number; owedToMe: number; holding: number }) {
  if (owe > 0) return <span className="numerals private shrink-0 text-[17px] font-semibold text-owe">{formatRupees(owe)}</span>;
  if (owedToMe > 0) return <span className="numerals private shrink-0 text-[17px] font-semibold text-pitch">+{formatRupees(owedToMe)}</span>;
  if (holding > 0) return <span className="shrink-0 text-right text-xs font-semibold text-muted">Holding<br /><span className="private">{formatRupees(holding)}</span></span>;
  return <Chip tone="green">Settled</Chip>;
}
