import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState, HeroAmount, HeroHeader, SameNameLine, TeamBadge, skyPill } from "@/components/kit";
import { formatRupees } from "@/lib/money/split";
import { TeamFilter } from "./TeamFilter";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess, getMyTeams, getSameNameLabels } from "@/lib/data";
import { teamsListMoney, toMyDues, type SameName } from "@shared/teams";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const supabase = await createClient();
  const [{ me, teams }, { data: members }, access, { data: dues }] = await Promise.all([
    getMyTeams(supabase),
    supabase.from("team_members").select("team_id, status"),
    getCreationAccess(supabase),
    // What you owe or hold in each team (the same numbers as Home).
    supabase.rpc("player_dues"),
  ]);
  const sameName = await getSameNameLabels(supabase, teams, me);
  // Per team: what you owe, or the team money you hold if you collect for it.
  const money = teamsListMoney(toMyDues(dues), teams, me);
  const open = teams.filter((t) => !t.closed_at);
  // The team that needs you most goes on the dark card: the most owed, else the most held.
  const featured = [...open].sort((a, b) =>
    ((money.get(b.id)?.owe ?? 0) - (money.get(a.id)?.owe ?? 0)) || ((money.get(b.id)?.holding ?? 0) - (money.get(a.id)?.holding ?? 0)))[0];
  const featuredMoney = featured ? money.get(featured.id) : undefined;
  const showFeatured = !!featured && !!featuredMoney && (featuredMoney.owe > 0 || featuredMoney.holding > 0);
  const rest = showFeatured ? open.filter((t) => t.id !== featured!.id) : open;
  const roleLabel = (r: string) => (r === "captain" ? "Captain" : r === "treasurer" ? "Treasurer" : "Player");
  const counts = new Map<string, number>();
  for (const m of (members ?? []) as { team_id: string; status: string }[]) {
    if (m.status === "active") counts.set(m.team_id, (counts.get(m.team_id) ?? 0) + 1);
  }

  return (
    <>
      <HeroHeader
        title="Teams"
        eyebrow="Your squads"
        tall={false}
        action={(access.canCreateTeam || access.canAskForTeam) && (
          <Link href="/teams/new" className={skyPill}>
            <PlusIcon size={16} /> {access.canAskForTeam ? "Start a team" : "New team"}
          </Link>
        )}
      />
      <main className={`${ui.pageHero} pt-5`}>
        {deleted && <p className={`${ui.success} mb-3`} role="status">Team deleted.</p>}
        {teams.length === 0 ? (
          <EmptyState title="No teams yet">{access.canCreateTeam ? "Create your team, or ask your captain to add your number." : access.canAskForTeam ? "Your team shows up here once your captain adds your number. Captains: tap Start a team to ask for yours." : "Your team shows up here once your captain adds your number."}</EmptyState>
        ) : (
          <>
            {showFeatured && (
              <Link href={`/teams/${featured!.id}`} className="obs block p-5 transition active:scale-[0.99]">
                <span className="flex items-center gap-3">
                  <TeamBadge name={featured!.name} logoUrl={featured!.logo_url} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{featured!.name}</span>
                    <SameNameLine label={sameName.get(featured!.id)} />
                    <span className="block text-[13px] text-muted">{roleLabel(featured!.role)} · {counts.get(featured!.id) ?? 0} players</span>
                  </span>
                  <ChevronIcon size={18} className="text-muted" />
                </span>
                <span className="mt-5 flex items-end justify-between gap-3">
                  <span>
                    <span className="label-mono block text-muted">{featuredMoney!.owe > 0 ? "You owe" : "Team money you hold"}</span>
                    <HeroAmount paise={featuredMoney!.owe > 0 ? featuredMoney!.owe : featuredMoney!.holding} className="mt-2 block text-[2.4rem]" />
                  </span>
                  {featuredMoney!.owe > 0 && <span className="obs-chip mb-1">Pay now</span>}
                </span>
              </Link>
            )}
            {rest.length > 0 && (
              <div className={showFeatured ? "mt-4" : ""}>
                {open.length > 5 ? (
                  <TeamFilter items={rest.map((t) => ({ id: t.id, name: t.name, also: sameName.get(t.id)?.text, card: <TeamCard team={t} sameName={sameName.get(t.id)} players={counts.get(t.id) ?? 0} money={money.get(t.id)} /> }))} />
                ) : (
                  <ul className="space-y-2.5">
                    {rest.map((t) => <li key={t.id}><TeamCard team={t} sameName={sameName.get(t.id)} players={counts.get(t.id) ?? 0} money={money.get(t.id)} /></li>)}
                  </ul>
                )}
              </div>
            )}
            {teams.some((t) => t.closed_at) && (
              <details className="group mt-6">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between rounded-3xl border-[1.5px] border-dashed border-line px-5 font-semibold text-muted [&::-webkit-details-marker]:hidden">
                  Closed teams
                  <span className="flex items-center gap-1.5"><span className="label-mono">{teams.filter((t) => t.closed_at).length}</span>
                    <ChevronIcon size={16} className="transition group-open:rotate-90" /></span>
                </summary>
                <ul className="mt-3 space-y-2.5 opacity-75">
                  {teams.filter((t) => t.closed_at).map((t) => <li key={t.id}><TeamCard team={t} sameName={sameName.get(t.id)} players={counts.get(t.id) ?? 0} closed /></li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </main>
    </>
  );
}

/** One team: badge, name, role and players, and what you owe or hold there. */
function TeamCard({ team: t, sameName, players, money, closed = false }: {
  team: { id: string; name: string; logo_url: string | null; role: string };
  sameName?: SameName;
  players: number;
  money?: { owe: number; holding: number; owedToMe: number };
  closed?: boolean;
}) {
  return (
    <Link href={`/teams/${t.id}`}
      className="flex min-h-[4.5rem] items-center gap-3 rounded-3xl border border-line bg-card px-4 py-3.5 shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)] transition active:scale-[0.99]">
      <TeamBadge name={t.name} size={44} logoUrl={t.logo_url} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{t.name}</span>
        <SameNameLine label={sameName} />
        <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
          {closed ? "Closed" : `${players} players`}
          {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
        </span>
      </span>
      {/* Money first when there is some; otherwise the team's status (owner, 9 Dec 2026): Active or Closed. */}
      {closed ? <Chip>Closed</Chip>
        : money && money.owe > 0 ? <span className="numerals text-[17px] font-semibold text-owe">{formatRupees(money.owe)}</span>
        : money && money.holding > 0 ? <span className="text-right text-xs font-semibold text-muted">Holding<br />{formatRupees(money.holding)}</span>
        : money && money.owedToMe > 0 ? <span className="numerals text-[17px] font-semibold text-pitch">+{formatRupees(money.owedToMe)}</span>
        : <Chip tone="green">Active</Chip>}
      <ChevronIcon size={18} className="text-muted" />
    </Link>
  );
}
