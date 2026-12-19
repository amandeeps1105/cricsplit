import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, EmptyState, HeroCard, HeroHeader, SectionTitle, TeamBadge, skyPill } from "@/components/kit";
import { CountUp } from "@/components/CountUp";
import { SwipeRow } from "@/components/SwipeRow";
import { AddPersonIcon, CheckIcon, ChevronIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import { Tabs } from "@/components/Tabs";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  canManage, collectorOf, getAvailability, getCreationAccess, getOwedBackByMatch, getMatchProgress, getMatchTotals, getMe, getMyMatchIds, getMySharesByMatch, getRoster, getTeam, getTeamDues, getTeamMatches, roleOf,
} from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { collectSummary, myTeamPosition } from "@shared/teams";
import { payBackReady } from "@shared/payback";
import { collectingMatches, matchDueRows, type OwedBack } from "@shared/dues-by-match";
import type { OpenDue } from "@shared/record";
import { DuesMatchChips, MatchDuesList } from "./DuesByMatch";
import { reminderText, upiReminderText, waLink } from "@/lib/share";
import { MatchList } from "./MatchList";
import { SetupChecklist } from "./SetupChecklist";
import { Tip } from "@/components/Tip";
import { AskCard, AvailabilityCards } from "@/components/Availability";
import { todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team" };

const ROLE_LABEL = { captain: "Captain", treasurer: "Treasurer", player: null } as const;

export default async function TeamPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ dues?: string }>;
}) {
  const { id } = await params;
  const { dues: duesFor } = await searchParams;
  const supabase = await createClient();
  // Two rounds of queries, each run in parallel.
  const [team, me, roster, allMatches, { data: myDues }] = await Promise.all([
    getTeam(supabase, id),
    getMe(supabase),
    getRoster(supabase, id),
    getTeamMatches(supabase, id),
    supabase.rpc("player_dues"),
  ]);
  if (!team) notFound();

  const manager = canManage(team, me);
  // Players see only the matches they played in; the captain and treasurer see all (owner, 6 Dec 2026).
  const played = manager || !me ? null : await getMyMatchIds(supabase, me, id);
  const matches = played ? allMatches.filter((m) => played.has(m.id)) : allMatches;
  const ids = matches.map((m) => m.id);
  const [dues, totals, mine, progress, access, openDues, owedBack, joinRequests, playing] = await Promise.all([
    manager ? getTeamDues(supabase, id) : Promise.resolve([]),
    getMatchTotals(supabase, ids),
    me ? getMySharesByMatch(supabase, me, ids) : Promise.resolve(new Map<string, number>()),
    getMatchProgress(supabase, id),
    getCreationAccess(supabase),
    // Dues by match (11 Dec 2026): what each player owes, and is owed, per match.
    manager ? supabase.rpc("team_open_dues", { p_team: id }).then((r) => ((r.data ?? []) as OpenDue[]).map((d) => ({
      ...d, amt: Number(d.amt), left_paise: Number(d.left_paise), review_paise: Number(d.review_paise) }))) : Promise.resolve([] as OpenDue[]),
    manager ? getOwedBackByMatch(supabase, id) : Promise.resolve([] as OwedBack[]),
    // Waiting to be let in through the join link (W27).
    roleOf(team, me) === "captain" && !team.closed_at
      ? supabase.rpc("team_join_requests_list", { p_team: id }).then((r) => ((r.data ?? []) as unknown[]).length) : Promise.resolve(0),
    team.closed_at ? Promise.resolve([]) : getAvailability(supabase, id),
  ]);
  const myRow = ((myDues ?? []) as { team_id: string; net_paise: number; pending_claims_paise: number }[]).find((d) => d.team_id === id);
  const collector = collectorOf(team);
  const iCollect = me === collector;
  // For the collector, a positive net means team money in hand, not a debt (shared with the app).
  const { balance: myBalance, holding: myHolding, toPay: myToPay } = myTeamPosition(myRow, iCollect);
  const { toCollect, owing, collectedPct, inReviewPaise, pendingClaims } = collectSummary(dues, collector);
  // Team money the collector holds now (a positive net for him): Pay back waits until it covers the player.
  const collectorHolding = dues.find((d) => d.player_id === collector)?.net_paise ?? 0;
  // The match chips show once two or more matches are being collected; ?dues=<match> picks one.
  const collecting = collectingMatches(openDues, owedBack);
  const duesMatch = collecting.length > 1 && collecting.some((m) => m.match_id === duesFor) ? duesFor! : null;
  const active = roster
    .filter((r) => r.member_status === "active");
  const myRole = roleOf(team, me);
  const byId = new Map(roster.map((r) => [r.player_id, r]));
  const unverified = active.filter((r) => !r.verified).length;
  // Players pay the collector by his UPI ID: without one there's no QR code on their Pay screen (4 Dec 2026).
  const collectorRow = byId.get(collector);
  const collectorNeedsUpi = !team.closed_at && !!collectorRow && !collectorRow.upi_id;
  const treasurerUpiReminder = collectorNeedsUpi && myRole === "captain" && !iCollect && collectorRow?.phone
    ? waLink(upiReminderText({ name: collectorRow.full_name, teamName: team.name, captainName: byId.get(team.captain_id)?.full_name }),
        collectorRow.phone.replace(/\D/g, ""))
    : null;
  // Round shortcuts under the dark card, for the jobs done most on this team.
  const shortcuts = [
    manager && owing.length > 0 && { href: "#dues", label: "Remind", icon: <WhatsAppIcon size={22} />, badge: owing.length },
    manager && { href: `/teams/${id}/payments`, label: "Approve", icon: <CheckIcon size={22} />, badge: pendingClaims },
    myRole === "captain" && !team.closed_at && { href: `/teams/${id}/players`, label: "Add player", icon: <AddPersonIcon size={22} />, badge: joinRequests },
    manager && !team.closed_at && access.canCreateMatch && { href: `/teams/${id}/matches/new`, label: "New match", icon: <PlusIcon size={22} /> },
  ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode; badge?: number }[];

  return (
    <>
      <HeroHeader
        back="/teams"
        eyebrow={
          team.closed_at
            ? "Closed team"
            : myRole === "captain" && !team.treasurer_id
              ? "You're captain & treasurer"
              : ROLE_LABEL[myRole] ? `You're ${ROLE_LABEL[myRole]?.toLowerCase()}` : `Captain ${byId.get(team.captain_id)?.full_name ?? ""}`
        }
        title={
          <span className="flex items-center gap-3">
            <TeamBadge name={team.name} logoUrl={team.logo_url} size={44} />
            <span className="min-w-0">{team.name}</span>
          </span>
        }
        action={
          <Link href={`/teams/${id}/players`} className={skyPill}>
            Team profile
          </Link>
        }
      />
      <main className={ui.pageHero}>
        {team.closed_at && (
          <p className="relative z-10 -mt-16 mb-20 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            This team is closed: everything was settled and its history is kept. The captain can reopen it from the team profile.
          </p>
        )}
        <HeroCard>
          <div className="flex items-center gap-4">
            {manager && (
              <div className="grid h-[5.5rem] w-[5.5rem] shrink-0 place-items-center rounded-full"
                style={{ background: `conic-gradient(#fff 0 ${collectedPct}%, rgb(255 255 255 / 0.14) ${collectedPct}% 100%)` }}
                role="img" aria-label={`${collectedPct}% collected`}>
                <div className="grid h-[4.75rem] w-[4.75rem] place-items-center rounded-full bg-obs-1 text-center">
                  <span>
                    <span className="amount-hero block text-[1.6rem]">{collectedPct}<span className="text-[0.55em] opacity-70">%</span></span>
                    <span className="label-mono mt-0.5 block text-[9px] text-muted">Collected</span>
                  </span>
                </div>
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="label-mono text-muted">
                {manager
                  ? "Still to collect"
                  : myHolding > 0
                    ? "Team money you're holding"
                    : myBalance > 0
                      ? "You owe this team"
                      : myBalance < 0
                        ? "Team owes you"
                        : "You owe nothing"}
              </p>
              <p className={`mt-2 ${manager ? "text-[2.3rem]" : "text-[2.8rem]"} ${(manager ? toCollect : myBalance) > 0 ? "text-ink" : "text-pitch"}`}>
                <CountUp paise={manager ? toCollect : myHolding || Math.abs(myBalance)} decimals={!manager} />
              </p>
              <p className="mt-1.5 text-[13px] text-muted">
                <span className="numerals">{matches.length}</span> match{matches.length === 1 ? "" : "es"}
                {inReviewPaise > 0 && manager && <> · <span className="text-gold-ink">{formatRupees(inReviewPaise)} In Review</span></>}
              </p>
            </div>
          </div>
          {/* Owed money (owner, 10 Dec 2026): who pays him back, and when. */}
          {!manager && !iCollect && myHolding === 0 && myBalance < 0 && (
            <p className="mt-4 text-sm text-muted" data-testid="paid-back-note">
              {byId.get(collector ?? "")?.full_name.split(" ")[0] ?? "Your collector"} collects the team&apos;s money, so he&apos;ll pay you back once
              the others have paid. You&apos;ll see it under Payments when he does.{" "}
              <Link href="/help#paid-back" className="font-semibold text-ink underline underline-offset-2">How paying back works</Link>
            </p>
          )}
          {manager && (
            <p className="mt-4 text-sm text-muted">
              {owing.length > 0 ? `${owing.length} player${owing.length === 1 ? "" : "s"} yet to pay` : "Everyone has paid"}
              {manager && myBalance > 0 ? `. Your own share: ${formatRupees(myToPay)}` : ""}
            </p>
          )}
          {(myBalance > 0 || manager) && (
            <div className={`mt-4 grid gap-2 border-t border-white/10 pt-4 ${myBalance > 0 && manager ? "grid-cols-2" : "grid-cols-1"}`}>
              {myBalance > 0 && (
                <Link href={`/teams/${id}/pay`}
                  className={myToPay > 0
                    ? "flex min-h-12 items-center justify-center rounded-full bg-cta px-4 font-semibold text-cta-ink shadow-[0_8px_18px_-10px_rgb(0_0_0/0.6)] active:scale-[0.98]"
                    : "flex min-h-12 items-center justify-center rounded-full border border-line bg-wash px-4 font-semibold text-ink"}>
                  {myToPay > 0 ? `Pay ${formatRupees(myToPay)}` : "Payment sent"}
                </Link>
              )}
              {manager && (
                <Link href={`/teams/${id}/payments`} className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-line bg-wash px-4 font-semibold text-ink active:scale-[0.98]">
                  Payments
                  {pendingClaims > 0 && (
                    <span className="numerals rounded-full bg-ball px-2 py-0.5 text-sm font-bold text-white">{pendingClaims}</span>
                  )}
                </Link>
              )}
            </div>
          )}
        </HeroCard>

        {collectorNeedsUpi && (iCollect || myRole === "captain") && (
          <div className="mt-5 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink" data-testid="collector-needs-upi">
            {iCollect ? (
              <>
                <p><strong className="font-semibold">Add your UPI ID so players can pay you.</strong> Until you do, there&apos;s no QR code on their Pay screen.</p>
                <Link href="/profile" className="mt-2 inline-block font-semibold underline decoration-gold-ink/30 underline-offset-4">Add UPI ID</Link>
              </>
            ) : (
              <>
                <p>
                  <strong className="font-semibold">{collectorRow?.full_name}, your treasurer, hasn&apos;t added a UPI ID</strong>, so players
                  can&apos;t pay yet. Remind him, or pick another treasurer.
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
                  {treasurerUpiReminder && (
                    <a href={treasurerUpiReminder} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 underline decoration-gold-ink/30 underline-offset-4">
                      <WhatsAppIcon size={15} /> Remind on WhatsApp
                    </a>
                  )}
                  <Link href={`/teams/${id}/players`} className="underline decoration-gold-ink/30 underline-offset-4">Pick another treasurer</Link>
                </div>
              </>
            )}
          </div>
        )}


        {shortcuts.length > 0 && (
          <nav aria-label="Team shortcuts" className="mt-5 flex justify-around gap-2 text-center">
            {shortcuts.map((q) => {
              const body = (
                <>
                  <span className="relative grid h-14 w-14 place-items-center rounded-[1.25rem] border border-line bg-card text-ink shadow-[0_8px_18px_-14px_rgb(16_24_40/0.5)]">
                    {q.icon}
                    {q.badge ? <b className="numerals absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-ball px-1 text-[11px] font-bold text-white ring-2 ring-chalk">{q.badge}</b> : null}
                  </span>
                  {q.label}
                </>
              );
              const cls = "flex w-[4.5rem] flex-col items-center gap-2 text-[12.5px] font-semibold text-muted transition active:scale-95";
              // A tab on this page (#dues) is a plain link, so the tabs see the change.
              return q.href.startsWith("#")
                ? <a key={q.label} href={q.href} className={cls}>{body}</a>
                : <Link key={q.label} href={q.href} className={cls}>{body}</Link>;
            })}
          </nav>
        )}

        {/* Only when he can follow every step: while matches are locked to the admin, other captains can't. */}
        {myRole === "captain" && !team.closed_at && access.canCreateMatch && (
          <SetupChecklist teamId={id} players={active.length} matches={matches.length}
            hasCosts={[...totals.values()].some((t) => t > 0)} finalized={matches.some((m) => m.status === "finalized")}
            draftId={matches.find((m) => m.status === "draft")?.id ?? null} />
        )}

        {access.availabilityOpen && !team.closed_at && (playing.length > 0 || myRole === "captain") && (
          <div className="mt-5 space-y-3" data-testid="whos-playing">
            <AvailabilityCards rows={playing} />
            {myRole === "captain" && playing.filter((q) => q.match_date >= todayIST()).length < 3 && <AskCard teamId={id} />}
          </div>
        )}

        <Tabs label="Team sections" items={[
          { id: "matches", label: "Matches", count: matches.length, content: (
            <>
        <SectionTitle
          action={
            manager && !team.closed_at && access.canCreateMatch && (
              <Link href={`/teams/${id}/matches/new`} className={ui.buttonSmall}>
                <PlusIcon size={16} /> New match
              </Link>
            )
          }
        >
          <span className="inline-flex items-center">Matches<Tip id="stages" label="Draft, Collecting, Settled and Archived" /></span>
        </SectionTitle>
        {matches.length === 0 ? (
          <EmptyState title="No matches yet">
            {manager ? "After your next game, add it here with who played and what it cost." : "Matches you play in will show up here."}
          </EmptyState>
        ) : (
          <>
            {manager && !team.closed_at && access.canCreateMatch && (
              <Link href={`/teams/${id}/matches/new?repeat=1`} className={`${ui.card} mb-3 flex items-center justify-between gap-3 px-4 py-3`}>
                <span>
                  <span className="block font-semibold">Repeat last match</span>
                  <span className="block text-sm text-muted">Same players, ground and shared costs</span>
                </span>
                <ChevronIcon size={18} />
              </Link>
            )}
            <MatchList matches={matches} manager={manager} totals={totals} progress={progress} mine={mine} />
          </>
        )}
            </>
          ) },
          ...(manager ? [{ id: "dues", label: "Dues", count: owing.length, content: (
            <>
            <SectionTitle>Dues</SectionTitle>
            {dues.every((d) => d.owed_paise === 0 && d.net_paise === 0) ? (
              <EmptyState title="Nothing owed yet">Dues appear once you finalize a match.</EmptyState>
            ) : dues.every((d) => d.net_paise === 0 && d.pending_claims_paise === 0) ? (
              <EmptyState title="All square">Everyone has paid, and nobody is owed anything.</EmptyState>
            ) : (
              <>
              {collecting.length > 1 && <DuesMatchChips teamId={id} matches={collecting} selected={duesMatch} />}
              {duesMatch ? (
                <MatchDuesList teamId={id} teamName={team.name} rows={matchDueRows(duesMatch, openDues, owedBack)}
                  people={new Map(dues.map((d) => [d.player_id, {
                    full_name: d.full_name, avatar_url: byId.get(d.player_id)?.avatar_url ?? null,
                    phone: byId.get(d.player_id)?.phone ?? null, net_paise: d.net_paise }]))}
                  owedTotal={new Map(dues.filter((d) => d.net_paise < 0).map((d) => [d.player_id, -d.net_paise]))}
                  collectorHolding={collectorHolding} progress={progress.get(duesMatch)} />
              ) : (
              <>
              <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
                {dues
                  .filter((d) => d.net_paise !== 0 || d.pending_claims_paise > 0)
                  // Who owes the most comes first.
                  .sort((a, b) => b.net_paise - a.net_paise)
                  .map((d) => {
                    const r = byId.get(d.player_id);
                    const isCollector = d.player_id === collector;
                    // Holding team money (the collector, or e.g. a former treasurer who hasn't handed it over).
                    const holder = d.held_paise > 0;
                    const owes = !isCollector && !holder && d.net_paise > 0;
                    const remind = owes && r?.phone
                      ? waLink(reminderText({ name: d.full_name, teamName: team.name, amountPaise: d.net_paise }), r.phone)
                      : null;
                    return (
                      <SwipeRow key={d.player_id} action={remind ? { href: remind, label: "Remind", icon: <WhatsAppIcon size={18} /> } : undefined}>
                      <div className="flex min-h-16 items-center gap-3 px-4 py-3">
                        <Avatar name={d.full_name} src={byId.get(d.player_id)?.avatar_url} size={40} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{d.full_name}</p>
                          <p className="text-xs capitalize text-muted">
                            {d.pending_claims_paise > 0
                              ? `${formatRupees(d.pending_claims_paise)} In Review`
                              : isCollector || holder
                                ? d.net_paise > 0
                                  ? isCollector ? "Holding team money" : "Holding team money to hand over"
                                  : "Team owes them; covered as players pay"
                                : d.member_status === "removed"
                                  ? "Former member"
                                  : d.net_paise < 0
                                    ? "Team owes them"
                                    : "Not paid yet"}
                          </p>
                        </div>
                        <span className={`numerals text-[17px] font-semibold ${owes ? "text-owe" : (isCollector || holder) && d.net_paise > 0 ? "text-ink" : "text-pitch"}`}>
                          {formatRupees(Math.abs(d.net_paise))}
                        </span>
                        {remind && (
                          <a
                            href={remind}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Remind ${d.full_name} on WhatsApp`}
                            className="grid h-10 w-10 place-items-center rounded-full bg-turf text-pitch transition active:scale-95"
                          >
                            <WhatsAppIcon size={18} />
                          </a>
                        )}
                        {!isCollector && holder && d.net_paise > 0 && manager && d.player_id !== me && (
                          <Link href={`/teams/${id}/payments#handover`} className={`${ui.buttonSmall} shrink-0`}>
                            Collect
                          </Link>
                        )}
                        {!isCollector && d.net_paise < 0 && manager && (
                          // Live once the collector holds enough team money to cover this player (11 Dec 2026);
                          // until then greyed out (the Payments page says how much is in hand, and offers "own pocket").
                          payBackReady(collectorHolding, -d.net_paise).ready ? (
                            <Link href={`/teams/${id}/payments#pay-back`} className={`${ui.buttonSmallPrimary} shrink-0`}>
                              Pay back
                            </Link>
                          ) : (
                            <Link href={`/teams/${id}/payments#pay-back`} data-testid="payback-later"
                              aria-label={`Pay back ${d.full_name} later: not enough team money in hand yet`}
                              className={`${ui.buttonSmall} shrink-0 opacity-50`}>
                              Pay back
                            </Link>
                          )
                        )}
                      </div>
                      </SwipeRow>
                    );
                  })}
              </ul>
              {owing.length > 0 && <p className="mt-2 text-center text-xs text-muted">Tip: swipe a player left to remind them on WhatsApp</p>}
              </>
              )}
              </>
            )}
            </>
          ) }] : []),
          { id: "squad", label: "Squad", count: active.length, content: (
            <>
        <SectionTitle>Squad</SectionTitle>
        <Link href={`/teams/${id}/players`} aria-label={myRole === "captain" ? "View and manage squad" : "View squad"}
          className={`${ui.card} flex items-center gap-4 p-4 transition active:scale-[0.99]`}>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-semibold">
              <span className="numerals">{active.length}</span> player{active.length === 1 ? "" : "s"}
            </p>
            <div className="mt-2 flex items-center">
              {active.slice(0, 5).map((r, i) => (
                <span key={r.player_id} className={`rounded-full ring-2 ring-card ${i ? "-ml-1.5" : ""}`}>
                  <Avatar name={r.full_name} src={r.avatar_url} size={34} />
                </span>
              ))}
              {active.length > 5 && (
                <span className="numerals -ml-1.5 grid h-[34px] min-w-[34px] place-items-center rounded-full bg-wash px-1.5 text-xs font-bold text-muted ring-2 ring-card">
                  +{active.length - 5}
                </span>
              )}
            </div>
            {unverified > 0 && (
              <p className="mt-2 text-xs text-muted">
                {active.length - unverified} verified, {unverified} not yet
              </p>
            )}
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-card px-3.5 py-2.5 text-sm font-semibold capitalize">
            {myRole === "captain" ? "View & Manage" : "View Squad"}
            <ChevronIcon size={16} className="text-muted" />
          </span>
        </Link>
            </>
          ) },
        ]} />
        {team.short_id && (
          <p className="mt-8 text-center text-xs text-faint">Team ID <span className="label-mono select-all">{team.short_id}</span></p>
        )}
      </main>
    </>
  );
}
