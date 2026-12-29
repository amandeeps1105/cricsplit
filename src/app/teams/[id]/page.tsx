import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, EmptyState, GradeBadge, TeamBadge } from "@/components/kit";
import { BendGlass } from "@/components/BendGlass";
import { Ground, GroundSheet } from "@/components/Ground";
import { Board, COLUMN, GroundHead, PHOTO_LINE, PHOTO_TITLE, type BoardFact } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { MoreMenu } from "@/components/MoreMenu";
import { Notice } from "@/components/Notice";
import { PlayerName } from "@/components/PlayerCard";
import { SwipeRow } from "@/components/SwipeRow";
import { ArrowIcon, ClockIcon, WhatsAppIcon } from "@/components/icons";
import { Tabs } from "@/components/Tabs";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  canManage, collectorOf, getAvailability, getCreationAccess, getOwedBackByMatch, getMatchProgress, getMatchTotals, getMe, getMyMatchIds, getMySharesByMatch, getRoster, getTeam, getTeamDues, getTeamMatches, roleOf,
} from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { collectSummary, myTeamPosition, ROLE_LABEL } from "@shared/teams";
import { playerTypesLabel } from "@shared/profile";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { payBackReady } from "@shared/payback";
import { collectingMatches, matchDueRows, type OwedBack } from "@shared/dues-by-match";
import type { OpenDue } from "@shared/record";
import { DuesMatchChips, MatchDuesList } from "./DuesByMatch";
import { reminderText, upiReminderText, waLink } from "@/lib/share";
import { FIRST_TICKETS, groupMatches, MatchList } from "./MatchList";
import type { MyPart } from "@shared/ticket-share";
import { SetupChecklist } from "./SetupChecklist";
import { AvailabilityCards } from "@/components/Availability";
import { todayIST } from "@/lib/format";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ dues?: string }>;
}) {
  const { id } = await params;
  const { dues: duesFor } = await searchParams;
  const supabase = await createClient();
  // Two rounds of queries, each run in parallel.
  const [team, me, roster, allMatches, { data: myDues }, progress] = await Promise.all([
    getTeam(supabase, id),
    getMe(supabase),
    getRoster(supabase, id),
    getTeamMatches(supabase, id),
    supabase.rpc("player_dues"),
    getMatchProgress(supabase, id),
  ]);
  if (!team) notFound();

  const manager = canManage(team, me);
  // Players see only the matches they played in; the captain and treasurer see all (owner, 6 Dec 2026).
  const played = manager || !me ? null : await getMyMatchIds(supabase, me, id);
  const matches = played ? allMatches.filter((m) => played.has(m.id)) : allMatches;
  // Costs and shares only for the matches shown at first: every open one, and the newest tickets of each pile (28 Dec 2026).
  const groups = groupMatches(matches, manager, progress);
  const ids = [...groups.open, ...groups.done.slice(0, FIRST_TICKETS), ...groups.archived.slice(0, FIRST_TICKETS)].map((m) => m.id);
  const [dues, totals, mine, access, openDues, owedBack, joinRequests, playing] = await Promise.all([
    manager ? getTeamDues(supabase, id) : Promise.resolve([]),
    getMatchTotals(supabase, ids),
    me ? getMySharesByMatch(supabase, me, ids) : Promise.resolve(new Map<string, MyPart>()),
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
  const { toCollect, owing, collectedPct, anythingOwed, inReviewPaise, pendingClaims } = collectSummary(dues, collector);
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
  // Ask who's playing (W28): the captain, up to 3 matches at a time.
  const canAsk = access.availabilityOpen && !team.closed_at && myRole === "captain"
    && playing.filter((q) => q.match_date >= todayIST()).length < 3;
  const firstName = (pid: string | null | undefined) => byId.get(pid ?? "")?.full_name.split(" ")[0];
  const fullName = (pid: string | null | undefined) => byId.get(pid ?? "")?.full_name;
  // Who runs the team, one under the other; yours says "You're ..." (owner, 26 Dec 2026).
  const captainLine = `Captain : ${fullName(team.captain_id) ?? ""}`;
  const treasurerLine = fullName(team.treasurer_id) ? [`Treasurer : ${fullName(team.treasurer_id)}`] : [];
  const lines = team.closed_at ? ["Closed team"]
    : myRole === "captain" ? (team.treasurer_id ? ["You're Captain", ...treasurerLine] : ["You're Captain & Treasurer"])
    : myRole === "treasurer" ? ["You're Treasurer", captainLine]
    : [captainLine, ...treasurerLine];
  // The scoreboard strip: the captain's money to collect, or the player's own.
  const facts: BoardFact[] = manager
    ? [
        { label: "To Collect", value: formatRupees(toCollect), href: "#dues" },
        { label: "In Review", value: pendingClaims > 0 ? pendingClaims : "None", href: `/teams/${id}/payments` },
        { label: "Collected", value: anythingOwed ? `${collectedPct}%` : "–" },
      ]
    : [
        myHolding > 0 ? { label: "You Hold", value: formatRupees(myHolding) }
          : myBalance < 0 ? { label: "Owes You", value: formatRupees(-myBalance) }
          : { label: "You Owe", value: myBalance > 0 ? formatRupees(myBalance) : "Nothing" },
        { label: "Matches", value: matches.length },
        { label: "Players", value: active.length },
      ];
  const remindFace = <><WhatsAppIcon size={20} /> Remind <span className="numerals">{owing.length}</span></>;
  // A tab on this page (#dues) is a plain link, so the tabs see the change.
  const remind = manager && owing.length > 0 && <a href="#dues" className={ui.photoButton}>{remindFace}</a>;
  const pay = myBalance > 0 && (myToPay > 0
    ? <Link href={`/teams/${id}/pay`} className={manager ? ui.buttonSmallPrimary : ui.photoButton} data-testid="team-pay">
        Pay {formatRupees(myToPay)}{!manager && <ArrowIcon size={20} />}
      </Link>
    : <Link href={`/teams/${id}/pay`} className={manager ? ui.buttonSmall : `${ui.photoGlass} flex-1`} data-testid="team-pay">
        {!manager && <BendGlass className="glass-button rounded-full" />}<span className="relative inline-flex items-center gap-2"><ClockIcon size={18} /> Payment sent</span>
      </Link>);
  // Starting a match is the + in the bottom bar (owner, 24 Dec 2026).
  const actions = manager ? remind : pay;

  mustAnswer();
  return (
    <>
      <GroundPreload photo="aerial" />
      <Ground photo="aerial" height={153.85} room={100} className="ground-bright" top={<>
        <GroundHead back="/teams" space={[64, 148]} actions={
          <MoreMenu title={team.name} line={lines.join("\n")} badge={<TeamBadge name={team.name} logoUrl={team.logo_url} size={52} />}>
            <Link href={`/teams/${id}/players`} className={ui.moreItem}>Team Profile</Link>
            {canAsk && <Link href={`/teams/${id}/playing/new`} className={ui.moreItem}>Ask Who&apos;s Playing</Link>}
            {manager && <Link href={`/teams/${id}/payments`} className={ui.moreItem}>Payments</Link>}
            {!manager && <Link href="/payments" className={ui.moreItem}>Your Payments</Link>}
            {myRole === "captain" && !team.closed_at && <Link href={`/teams/${id}/players#join-link-title`} className={ui.moreItem}>Share the Join Link</Link>}
          </MoreMenu>
        }>
          {/* The logo starts level with the name's first line, however many lines the name takes (owner, 25 Dec 2026). */}
          <div className="flex items-start gap-3.5 pt-3">
            <span className="mt-[7px] shrink-0"><TeamBadge name={team.name} logoUrl={team.logo_url} size={60} /></span>
            <div className="min-w-0">
              <h1 className={PHOTO_TITLE}>{team.name}</h1>
              {lines.map((l) => <p key={l} className={PHOTO_LINE}>{l}</p>)}
            </div>
          </div>
        </GroundHead>
        <div className={`${COLUMN} pb-[1.125rem]`}>
          <Board facts={facts} />
          {actions && <div className="mt-3 flex gap-2.5" data-testid="team-actions"><Steady>{actions}</Steady></div>}
        </div>
      </>}>
      <GroundSheet>
      <PageMain className={`${COLUMN} [&>*:first-child]:mt-0`}>
        {team.closed_at && (
          <p className="mb-4 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            This team is closed: everything was settled and its history is kept. The captain can reopen it from the team profile.
          </p>
        )}
        {joinRequests > 0 && (
          <Notice href={`/teams/${id}/players`} count={joinRequests} title={joinRequests === 1 ? "Player wants to join" : "Players want to join"}>
            They used your join link. Let them in, or decline.
          </Notice>
        )}
        {manager && pay && (
          <div className={`${ui.card} mb-3 flex flex-wrap items-center justify-between gap-3 px-[1.125rem] py-3.5`}>
            <span className="text-muted">Your own share <span className="numerals ml-1 text-xl font-medium text-ink">{formatRupees(myBalance)}</span></span>
            {pay}
          </div>
        )}
        {/* Owed money (owner, 10 Dec 2026): who pays him back, and when. */}
        {!manager && !iCollect && myHolding === 0 && myBalance < 0 && (
          <p className={`${ui.card} mb-3 px-[1.125rem] py-3.5 text-[15px] text-muted`} data-testid="paid-back-note">
            {firstName(collector) ?? "Your collector"} collects the team&apos;s money, so he&apos;ll pay you back once
            the others have paid. You&apos;ll see it under Payments when he does.{" "}
            <Link href="/help#paid-back" className="font-semibold text-ink underline underline-offset-2">How paying back works</Link>
          </p>
        )}

        {collectorNeedsUpi && (iCollect || myRole === "captain") && (
          <div className="mb-3 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink" data-testid="collector-needs-upi">
            {iCollect ? (
              <>
                <p><strong className="font-semibold">Add your UPI ID so players can pay you.</strong> Until you do, there&apos;s no QR code on their Pay screen.</p>
                <Link href="/profile#details" className="mt-2 inline-block font-semibold underline decoration-gold-ink/30 underline-offset-4">Add UPI ID</Link>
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


        {/* Only when he can follow every step: while matches are locked to the admin, other captains can't. */}
        {myRole === "captain" && !team.closed_at && access.canCreateMatch && (
          <SetupChecklist teamId={id} players={active.length} matches={matches.length}
            hasCosts={[...totals.values()].some((t) => t > 0)} finalized={matches.some((m) => m.status === "finalized")}
            draftId={matches.find((m) => m.status === "draft")?.id ?? null} />
        )}

        {playing.length > 0 && (
          <div className="mb-3" data-testid="whos-playing"><AvailabilityCards rows={playing} /></div>
        )}

        <Tabs label="Team sections" items={[
          { id: "matches", label: "Matches", count: matches.length, content: (
            <>
        <h2 className="sr-only">Matches</h2>
        {matches.length === 0 ? (
          <EmptyState title="No matches yet">
            {manager ? "After your next game, add it here with who played and what it cost." : "Matches you play in will show up here."}
          </EmptyState>
        ) : (
          <MatchList matches={matches} manager={manager} totals={totals} progress={progress} mine={mine} collects={!!me && collectorOf(team) === me} player={roster.some((r) => r.player_id === me)} />
        )}
            </>
          ) },
          ...(manager ? [{ id: "dues", label: "Dues", count: owing.length, content: (
            <>
            <h2 className="sr-only">Dues</h2>
            <p className="mb-3 px-1.5 text-muted">
              {owing.length > 0 ? `${owing.length} player${owing.length === 1 ? "" : "s"} yet to pay` : "Everyone has paid"}
              {inReviewPaise > 0 && <>, <span className="numerals">{formatRupees(inReviewPaise)}</span> In Review</>}
            </p>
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
              <ul className={`${ui.card} divide-y divide-line overflow-hidden`}><Steady>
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
                      <div className="flex min-h-[4.5rem] items-center gap-3 px-[1.125rem] py-3"><Steady>
                        <Avatar name={d.full_name} src={byId.get(d.player_id)?.avatar_url} size={44} />
                        <div className="min-w-0 flex-1">
                          <p className="break-words font-semibold">{d.full_name}</p>
                          <p className="text-sm text-muted">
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
                        <span className={`numerals text-[19px] font-medium ${owes ? "text-ink" : (isCollector || holder) && d.net_paise > 0 ? "text-ink" : "text-pitch"}`}>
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
                      </Steady></div>
                      </SwipeRow>
                    );
                  })}
              </Steady></ul>
              {owing.length > 0 && <p className="mt-2 px-1.5 text-center text-[15px] text-muted">Tip: swipe a player left to remind them on WhatsApp</p>}
              </>
              )}
              </>
            )}
            </>
          ) }] : []),
          { id: "squad", label: "Squad", count: active.length, content: (
            <>
        <h2 className="sr-only">Squad</h2>
        {unverified > 0 && <p className="mb-3 px-1.5 text-muted">{active.length - unverified} verified, {unverified} not yet</p>}
        <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} data-testid="squad-list"><Steady>
          {active.map((r) => (
            <li key={r.player_id} className="flex min-h-[4.5rem] items-center gap-3 py-3">
              <Avatar name={r.full_name} src={r.avatar_url} size={44} />
              <div className="min-w-0 flex-1">
                <p className="relative flex min-w-0 flex-wrap items-center gap-x-1 font-semibold">
                  <PlayerName teamId={id} playerId={r.player_id} name={r.full_name} role={r.role} verified={r.verified} className="!whitespace-normal break-words" />
                  {r.verified && <VerifiedBadge />}
                  {r.player_id === me && <span className="shrink-0 font-normal text-muted">(You)</span>}
                </p>
                <p className="text-sm text-muted">
                  {[r.role === "player" ? null : ROLE_LABEL[r.role], r.verified ? playerTypesLabel(r.player_types) : "Not verified yet"].filter(Boolean).join(", ") || "Player"}
                </p>
              </div>
              <GradeBadge grade={r.pay_grade} size={34} />
            </li>
          ))}
        </Steady></ul>
        <Link href={`/teams/${id}/players`} className={`${ui.buttonGhost} mt-3.5 !normal-case`}>
          {myRole === "captain" && !team.closed_at ? "Add Players and Manage Squad" : "View Team Profile"}
        </Link>
            </>
          ) },
        ]} />
        {team.short_id && (
          <p className="mt-6 text-center text-[15px] text-muted">Team ID : <span className="numerals select-all">{team.short_id}</span></p>
        )}
      </PageMain>
      </GroundSheet>
      </Ground>
    </>
  );
}
