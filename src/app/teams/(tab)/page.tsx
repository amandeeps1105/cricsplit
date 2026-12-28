import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState, SameNameLine, TeamBadge } from "@/components/kit";
import { Ground, GroundSheet } from "@/components/Ground";
import { COLUMN, GroundHead, PHOTO_LABEL, PHOTO_TITLE } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { formatRupees } from "@/lib/money/split";
import { TeamFilter } from "./TeamFilter";
import { Fold } from "@/components/Fold";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess, getMyTeams, getSameNameLabels } from "@/lib/data";
import { onlyTeams } from "@shared/batches";
import { teamsListMoney, toMyDues, type SameName } from "@shared/teams";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const supabase = await createClient();
  const teamsAsked = getMyTeams(supabase);
  const [{ me, teams }, { data: members }, access, { data: dues }] = await Promise.all([
    teamsAsked,
    teamsAsked.then(({ teams }) => onlyTeams(supabase.from("team_members").select("team_id, status"), teams.map((t) => t.id))),
    getCreationAccess(supabase),
    // What you owe or hold in each team (the same numbers as Home).
    supabase.rpc("player_dues"),
  ]);
  const sameName = await getSameNameLabels(supabase, teams, me);
  // Per team: what you owe, or the team money you hold if you collect for it.
  const money = teamsListMoney(toMyDues(dues), teams, me);
  const open = teams.filter((t) => !t.closed_at);
  // The team that needs you most comes first: the most owed, else the most held.
  const featured = [...open].sort((a, b) =>
    ((money.get(b.id)?.owe ?? 0) - (money.get(a.id)?.owe ?? 0)) || ((money.get(b.id)?.holding ?? 0) - (money.get(a.id)?.holding ?? 0)))[0];
  const featuredMoney = featured ? money.get(featured.id) : undefined;
  const showFeatured = !!featured && !!featuredMoney && (featuredMoney.owe > 0 || featuredMoney.holding > 0);
  const rest = showFeatured ? open.filter((t) => t.id !== featured!.id) : open;
  const counts = new Map<string, number>();
  for (const m of (members ?? []) as { team_id: string; status: string }[]) {
    if (m.status === "active") counts.set(m.team_id, (counts.get(m.team_id) ?? 0) + 1);
  }

  const card = (t: (typeof teams)[number]) => (
    <TeamCard team={t} sameName={sameName.get(t.id)} players={counts.get(t.id) ?? 0} money={money.get(t.id)} closed={!!t.closed_at} />
  );
  const closed = teams.filter((t) => t.closed_at);

  return (
    <>
      <GroundPreload photo="rope" />
      <Ground photo="rope" height={92.31} room={80} top={
        // Left of the bell (owner, 28 Dec 2026; it was under the list).
        <GroundHead space={[81, 148]} lead={(access.canCreateTeam || access.canAskForTeam) && (
          <Link href="/teams/new" className="sky-btn !flex !w-auto items-center gap-1.5 whitespace-nowrap pl-3 pr-4 text-[15px] font-semibold">
            <PlusIcon size={18} /> {access.canAskForTeam ? "Start a Team" : "Start a New Team"}
          </Link>
        )}>
          <p className={`${PHOTO_LABEL} pt-3.5`}>Your squads</p>
          <h1 className={PHOTO_TITLE}>Teams</h1>
        </GroundHead>
      }>
        <GroundSheet>
          <PageMain className={COLUMN}>
            {deleted && <p className={`${ui.success} mb-3`} role="status">Team deleted.</p>}
            {teams.length === 0 && (
              <EmptyState title="No teams yet">{access.canCreateTeam ? "Create your team, or ask your captain to add your number." : access.canAskForTeam ? "Your team shows up here once your captain adds your number. Captains: tap Start a Team to ask for yours." : "Your team shows up here once your captain adds your number."}</EmptyState>
            )}
            {showFeatured && <div className="mb-3">{card(featured!)}</div>}
            {rest.length > 0 && (open.length > 5 ? (
              <TeamFilter items={rest.map((t) => ({ id: t.id, name: t.name, also: sameName.get(t.id)?.text, card: card(t) }))} />
            ) : (
              <ul className="space-y-3"><Steady>{rest.map((t) => <li key={t.id}>{card(t)}</li>)}</Steady></ul>
            ))}
            {closed.length > 0 && (
              <div className={`${ui.card} mt-6`}>
                <Fold title="Closed Teams" hint={`${closed.length} closed`} bodyClassName="p-3">
                  <ul className="space-y-3"><Steady>{closed.map((t) => <li key={t.id}>{card(t)}</li>)}</Steady></ul>
                </Fold>
              </div>
            )}
          </PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}

const ROLE: Record<string, string> = { captain: "Captain", treasurer: "Treasurer", player: "Player" };

/** One team: badge, name, players and your role (a pill); under a line, what you owe (with Pay), hold, or are owed there. */
function TeamCard({ team: t, sameName, players, money, closed = false }: {
  team: { id: string; name: string; logo_url: string | null; role: string };
  sameName?: SameName;
  players: number;
  money?: { owe: number; holding: number; owedToMe: number };
  closed?: boolean;
}) {
  const row = closed || !money ? null
    : money.owe > 0 ? { label: "You owe", amount: money.owe, href: `/teams/${t.id}/pay`, action: "Pay" }
    : money.holding > 0 ? { label: "You hold", amount: money.holding, href: `/teams/${t.id}/payments`, action: "Payments" }
    : money.owedToMe > 0 ? { label: "Owes you", amount: money.owedToMe, href: null, action: null }
    : null;
  return (
    <div className="card-surface px-[1.125rem]" data-testid="team-card">
      <Link href={`/teams/${t.id}`} className="flex min-h-[5rem] items-center gap-3 py-3.5 transition active:opacity-70">
        <TeamBadge name={t.name} size={48} logoUrl={t.logo_url} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-semibold">{t.name}</span>
          <SameNameLine label={sameName} />
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">{players} {players === 1 ? "Player" : "Players"} <Chip tone="plain">{ROLE[t.role] ?? "Player"}</Chip></span>
        </span>
        {/* The team's status when there's no money to show (owner, 9 Dec 2026): Active or Closed. */}
        {closed ? <Chip>Closed</Chip> : !row && <Chip tone="green">Active</Chip>}
        <ChevronIcon size={18} className="shrink-0 text-muted" />
      </Link>
      {row && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pb-3.5 pt-3">
          <span className="text-muted">{row.label} <span className="numerals ml-1 text-xl font-medium text-ink">{formatRupees(row.amount)}</span></span>
          {row.href && (
            <Link href={row.href} aria-label={`${row.action}, ${t.name}`} className={row.action === "Pay" ? ui.buttonSmallPrimary : ui.buttonSmall}>{row.action}</Link>
          )}
        </div>
      )}
    </div>
  );
}
