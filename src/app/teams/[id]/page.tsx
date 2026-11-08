import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Chip, EmptyState, GradeBadge, HeroCard, HeroHeader, SectionTitle, TeamBadge } from "@/components/kit";
import { playerTypesLabel } from "@/lib/profile";
import { ChevronIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  canManage, collectorOf, getMatchTotals, getMe, getMySharesByMatch, getRoster, getTeam, getTeamDues, getTeamMatches, roleOf,
} from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { matchTitle, shortDate } from "@/lib/format";
import { reminderText, waLink } from "@/lib/share";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team" };

const ROLE_LABEL = { captain: "Captain", treasurer: "Treasurer", player: null } as const;

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Two rounds of queries, each run in parallel.
  const [team, me, roster, matches, { data: myDues }] = await Promise.all([
    getTeam(supabase, id),
    getMe(supabase),
    getRoster(supabase, id),
    getTeamMatches(supabase, id),
    supabase.rpc("player_dues"),
  ]);
  if (!team) notFound();

  const manager = canManage(team, me);
  const ids = matches.map((m) => m.id);
  const [dues, totals, mine] = await Promise.all([
    manager ? getTeamDues(supabase, id) : Promise.resolve([]),
    getMatchTotals(supabase, ids),
    me ? getMySharesByMatch(supabase, me, ids) : Promise.resolve(new Map<string, number>()),
  ]);
  const myRow = ((myDues ?? []) as { team_id: string; net_paise: number; pending_claims_paise: number }[]).find((d) => d.team_id === id);
  const collector = collectorOf(team);
  const iCollect = me === collector;
  // For the collector, a positive net means team money in hand, not a debt.
  const myNet = Number(myRow?.net_paise ?? 0);
  const myBalance = iCollect ? Math.min(0, myNet) : myNet;
  const myHolding = iCollect ? Math.max(0, myNet) : 0;
  // What's left after payments In Review.
  const myToPay = Math.max(0, myBalance - Number(myRow?.pending_claims_paise ?? 0));

  const others = dues.filter((d) => d.player_id !== collector);
  const toCollect = others.reduce((s, d) => s + Math.max(0, d.net_paise), 0);
  const owing = others.filter((d) => d.net_paise > 0);
  const active = roster
    .filter((r) => r.member_status === "active");
  const myRole = roleOf(team, me);
  const pendingClaims = dues.filter((d) => d.pending_claims_paise > 0).length;
  const byId = new Map(roster.map((r) => [r.player_id, r]));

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
          <Link href={`/teams/${id}/players`} className="rounded-full bg-white/15 px-3.5 py-2 text-sm font-bold capitalize text-white backdrop-blur active:scale-95">
            Team profile
          </Link>
        }
      />
      <main className={ui.pageHero}>
        {team.closed_at && (
          <p className="relative z-10 mb-3 rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            This team is closed: everything was settled and its history is kept. The captain can reopen it from the team profile.
          </p>
        )}
        <HeroCard>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold capitalize text-muted">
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
              <p className={`numerals text-[2.6rem] font-extrabold leading-tight ${(manager ? toCollect : myBalance) > 0 ? "text-owe" : "text-pitch"}`}>
                {formatRupees(manager ? toCollect : myHolding || Math.abs(myBalance))}
              </p>
            </div>
            <div className="flex gap-4 pt-1 text-right">
              <div>
                <p className="text-xs font-semibold capitalize text-muted">Matches</p>
                <p className="numerals text-2xl font-extrabold">{matches.length}</p>
              </div>
              <div>
                <p className="text-xs font-semibold capitalize text-muted">Squad</p>
                <p className="numerals text-2xl font-extrabold">{active.length}</p>
              </div>
            </div>
          </div>
          {manager && (
            <p className="text-sm text-muted">
              {owing.length > 0 ? `${owing.length} player${owing.length === 1 ? "" : "s"} yet to pay` : "Everyone has paid"}
              {manager && myBalance > 0 ? `. Your own share: ${formatRupees(myToPay)}` : ""}
            </p>
          )}
          {(myBalance > 0 || manager) && (
            <div className={`mt-4 grid gap-2 ${myBalance > 0 && manager ? "grid-cols-2" : "grid-cols-1"}`}>
              {myBalance > 0 && (
                <Link href={`/teams/${id}/pay`}
                  className={myToPay > 0
                    ? "flex min-h-12 items-center justify-center rounded-2xl bg-ball px-4 font-extrabold text-white shadow-[0_10px_20px_-10px_rgb(226_59_46/0.9)] active:scale-[0.98]"
                    : ui.buttonGhost}>
                  {myToPay > 0 ? `Pay ${formatRupees(myToPay)}` : "Payment sent"}
                </Link>
              )}
              {manager && (
                <Link href={`/teams/${id}/payments`} className={`${ui.buttonGhost} rounded-2xl`}>
                  Payments
                  {pendingClaims > 0 && (
                    <span className="numerals rounded-full bg-ball px-2 py-0.5 text-sm font-bold text-white">{pendingClaims}</span>
                  )}
                </Link>
              )}
            </div>
          )}
        </HeroCard>

        <SectionTitle
          action={
            manager && !team.closed_at && (
              <Link href={`/teams/${id}/matches/new`} className={ui.buttonSmall}>
                <PlusIcon size={16} /> New match
              </Link>
            )
          }
        >
          Matches
        </SectionTitle>
        {matches.length === 0 ? (
          <EmptyState title="No matches yet">
            {manager ? "After your next game, add it here with who played and what it cost." : "Matches your team plays will show up here."}
          </EmptyState>
        ) : (
          <ul className="space-y-2.5">
            {matches.map((m) => {
              const [day, mon] = shortDate(m.match_date).split(" ");
              const share = mine.get(m.id);
              return (
                <li key={m.id}>
                  <Link href={`/matches/${m.id}`} className="flex items-center gap-3.5 rounded-[1.25rem] bg-card px-4 py-3.5 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)] transition active:scale-[0.99]">
                    <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-panel py-1.5 text-white">
                      <span className="numerals text-xl font-extrabold leading-none">{day}</span>
                      <span className="text-[11px] text-board-text">{mon}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{matchTitle(m)}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                        {m.status === "draft" && <Chip tone="gold">Draft</Chip>}
                        <span className="truncate">{m.venue ?? (manager ? `${formatRupees(totals.get(m.id) ?? 0)} total` : "")}</span>
                      </span>
                    </span>
                    <span className="text-right">
                      {manager ? (
                        <span className="numerals text-lg font-bold">{formatRupees(totals.get(m.id) ?? 0)}</span>
                      ) : share !== undefined ? (
                        <span className="numerals text-lg font-bold">{formatRupees(share)}</span>
                      ) : (
                        <span className="text-sm text-muted">Didn't play</span>
                      )}
                    </span>
                    <ChevronIcon size={18} className="text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {manager && (
          <>
            <SectionTitle>Dues</SectionTitle>
            {dues.every((d) => d.owed_paise === 0 && d.net_paise === 0) ? (
              <EmptyState title="Nothing owed yet">Dues appear once you finalize a match.</EmptyState>
            ) : dues.every((d) => d.net_paise === 0 && d.pending_claims_paise === 0) ? (
              <EmptyState title="All square">Everyone has paid, and nobody is owed anything.</EmptyState>
            ) : (
              <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
                {dues
                  .filter((d) => d.net_paise !== 0 || d.pending_claims_paise > 0)
                  .map((d) => {
                    const r = byId.get(d.player_id);
                    const isCollector = d.player_id === collector;
                    // Holding team money (the collector, or e.g. a former treasurer who hasn't handed it over).
                    const holder = d.held_paise > 0;
                    const owes = !isCollector && !holder && d.net_paise > 0;
                    return (
                      <li key={d.player_id} className="flex items-center gap-3 px-4 py-3">
                        <Avatar name={d.full_name} src={byId.get(d.player_id)?.avatar_url} size={36} />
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
                        <span className={`numerals text-lg font-bold ${owes ? "text-owe" : (isCollector || holder) && d.net_paise > 0 ? "text-ink" : "text-pitch"}`}>
                          {formatRupees(Math.abs(d.net_paise))}
                        </span>
                        {owes && r?.phone && (
                          <a
                            href={waLink(reminderText({ name: d.full_name, teamName: team.name, amountPaise: d.net_paise }), r.phone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Remind ${d.full_name} on WhatsApp`}
                            className="grid h-9 w-9 place-items-center rounded-full bg-turf text-pitch transition hover:bg-outfield hover:text-white"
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
                          <Link href={`/teams/${id}/payments#pay-back`} className={`${ui.buttonSmallPrimary} shrink-0`}>
                            Pay back
                          </Link>
                        )}
                      </li>
                    );
                  })}
              </ul>
            )}
          </>
        )}

        <SectionTitle
          action={
            <Link href={`/teams/${id}/players`} className="text-sm font-semibold capitalize text-pitch">
              {myRole === "captain" ? "Manage" : "See all"}
            </Link>
          }
        >
          Squad
        </SectionTitle>
        <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
          {active.slice(0, 8).map((r) => (
            <li key={r.player_id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={r.full_name} src={r.avatar_url} size={36} />
              <p className="min-w-0 flex-1 truncate font-medium">
                {r.full_name}
                {r.player_id === me && <span className="text-muted"> (you)</span>}
                {r.player_types?.length > 0 && <span className="block text-xs font-normal text-muted sm:hidden">{playerTypesLabel(r.player_types)}</span>}
              </p>
              {ROLE_LABEL[r.role] && (
                <Chip tone="gold">{r.role === "captain" && !team.treasurer_id ? "Captain & Treasurer" : ROLE_LABEL[r.role]}</Chip>
              )}
              {!r.verified && <Chip>Not registered yet</Chip>}
              {r.player_types?.length > 0 && <span className="hidden text-xs text-muted sm:inline">{playerTypesLabel(r.player_types)}</span>}
              <GradeBadge grade={r.pay_grade} size={28} />
            </li>
          ))}
          {active.length > 8 && (
            <li className="px-4 py-3 text-sm">
              <Link href={`/teams/${id}/players`} className={ui.link}>
                See all {active.length} players
              </Link>
            </li>
          )}
        </ul>
      </main>
    </>
  );
}
