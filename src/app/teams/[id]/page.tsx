import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, BoardFigure, Chip, EmptyState, Scoreboard, SectionTitle, TopBar } from "@/components/kit";
import { ChevronIcon, PlusIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  canManage, getMatchTotals, getMe, getMySharesByMatch, getRoster, getTeam, getTeamDues, getTeamMatches, roleOf,
} from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { TIER_LABELS } from "@/lib/money/payScore";
import { matchTitle, shortDate } from "@/lib/format";
import { reminderText, waLink } from "@/lib/share";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team" };

const ROLE_LABEL = { captain: "Captain", treasurer: "Treasurer", player: null } as const;

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [team, me] = await Promise.all([getTeam(supabase, id), getMe(supabase)]);
  if (!team) notFound();

  const manager = canManage(team, me);
  const [roster, matches, dues] = await Promise.all([
    getRoster(supabase, id),
    getTeamMatches(supabase, id),
    manager ? getTeamDues(supabase, id) : Promise.resolve([]),
  ]);
  const ids = matches.map((m) => m.id);
  const [totals, mine] = await Promise.all([getMatchTotals(supabase, ids), me ? getMySharesByMatch(supabase, me, ids) : new Map<string, number>()]);
  const { data: myDues } = await supabase.rpc("player_dues");
  const myBalance = Number(
    ((myDues ?? []) as { team_id: string; balance_paise: number }[]).find((d) => d.team_id === id)?.balance_paise ?? 0,
  );

  const toCollect = dues.reduce((s, d) => s + Math.max(0, d.balance_paise), 0);
  const owing = dues.filter((d) => d.balance_paise > 0);
  const ROLE_ORDER = { captain: 0, treasurer: 1, player: 2 } as const;
  const active = roster
    .filter((r) => r.member_status === "active")
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.full_name.localeCompare(b.full_name));
  const myRole = roleOf(team, me);
  const byId = new Map(roster.map((r) => [r.player_id, r]));

  return (
    <>
      <TopBar
        back="/dashboard"
        title={team.name}
        action={
          <Link href={`/teams/${id}/players`} className={ui.buttonSmall}>
            Squad
          </Link>
        }
      />
      <main className={ui.page}>
        <Scoreboard className="animate-rise">
          <div className="flex items-end justify-between gap-4">
            {manager ? (
              <BoardFigure label="Still to collect" value={formatRupees(toCollect)} tone={toCollect > 0 ? "white" : "bail"} />
            ) : (
              <BoardFigure
                label={myBalance > 0 ? "You owe this team" : myBalance < 0 ? "Team owes you" : "You owe nothing"}
                value={formatRupees(Math.abs(myBalance))}
                tone={myBalance > 0 ? "white" : "bail"}
              />
            )}
            <div className="flex gap-5 text-right">
              <div>
                <p className="text-[13px] text-board-text">Matches</p>
                <p className="numerals text-[1.85rem] font-extrabold leading-[0.95]">{matches.length}</p>
              </div>
              <div>
                <p className="text-[13px] text-board-text">Squad</p>
                <p className="numerals text-[1.85rem] font-extrabold leading-[0.95]">{active.length}</p>
              </div>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-board-line pt-3 text-sm text-board-text">
            <span>
              {manager
                ? owing.length > 0
                  ? `${owing.length} player${owing.length === 1 ? "" : "s"} yet to pay`
                  : "Everyone has paid"
                : `Captain ${byId.get(team.captain_id)?.full_name ?? ""}`}
            </span>
            {ROLE_LABEL[myRole] && <span className="font-semibold text-bail">You're {ROLE_LABEL[myRole]?.toLowerCase()}</span>}
          </div>
        </Scoreboard>

        <SectionTitle
          action={
            manager && (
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
          <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
            {matches.map((m) => {
              const [day, mon] = shortDate(m.match_date).split(" ");
              const share = mine.get(m.id);
              return (
                <li key={m.id}>
                  <Link href={`/matches/${m.id}`} className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-turf/50">
                    <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-board py-1.5 text-white">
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
            {dues.every((d) => d.owed_paise === 0 && d.balance_paise === 0) ? (
              <EmptyState title="Nothing owed yet">Dues appear once you finalize a match.</EmptyState>
            ) : (
              <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
                {dues
                  .filter((d) => d.balance_paise !== 0 || d.pending_claims_paise > 0)
                  .map((d) => {
                    const r = byId.get(d.player_id);
                    return (
                      <li key={d.player_id} className="flex items-center gap-3 px-4 py-3">
                        <Avatar name={d.full_name} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{d.full_name}</p>
                          <p className="text-xs text-muted">
                            {d.pending_claims_paise > 0
                              ? `${formatRupees(d.pending_claims_paise)} to confirm`
                              : d.member_status === "removed"
                                ? "Former member"
                                : d.balance_paise < 0
                                  ? "Team owes them"
                                  : "Not paid yet"}
                          </p>
                        </div>
                        <span className={`numerals text-lg font-bold ${d.balance_paise > 0 ? "text-ball" : "text-outfield"}`}>
                          {formatRupees(Math.abs(d.balance_paise))}
                        </span>
                        {d.balance_paise > 0 && r?.phone && (
                          <a
                            href={waLink(reminderText({ name: d.full_name, teamName: team.name, amountPaise: d.balance_paise }), r.phone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Remind ${d.full_name} on WhatsApp`}
                            className="grid h-9 w-9 place-items-center rounded-full bg-turf text-outfield transition hover:bg-outfield hover:text-white"
                          >
                            <WhatsAppIcon size={18} />
                          </a>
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
            <Link href={`/teams/${id}/players`} className="text-sm font-semibold text-outfield">
              {myRole === "captain" ? "Manage" : "See all"}
            </Link>
          }
        >
          Squad
        </SectionTitle>
        <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
          {active.slice(0, 8).map((r) => (
            <li key={r.player_id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={r.full_name} size={36} />
              <p className="min-w-0 flex-1 truncate font-medium">
                {r.full_name}
                {r.player_id === me && <span className="text-muted"> (you)</span>}
              </p>
              {ROLE_LABEL[r.role] && <Chip tone="gold">{ROLE_LABEL[r.role]}</Chip>}
              {!r.verified && <Chip>Not joined yet</Chip>}
              {r.pay_tier && <Chip tone="green">{TIER_LABELS[r.pay_tier]}</Chip>}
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
