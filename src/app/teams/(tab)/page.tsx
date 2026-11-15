import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState, HeroHeader, TeamBadge } from "@/components/kit";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess, getMyTeams } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const supabase = await createClient();
  const [{ teams }, { data: members }, access] = await Promise.all([
    getMyTeams(supabase),
    supabase.from("team_members").select("team_id, status"),
    getCreationAccess(supabase),
  ]);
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
        action={access.canCreateTeam && (
          <Link href="/teams/new" className="inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-2 text-sm font-bold capitalize text-pitch shadow-sm active:scale-95">
            <PlusIcon size={16} /> New team
          </Link>
        )}
      />
      <main className={`${ui.pageHero} pt-5`}>
        {deleted && <p className={`${ui.success} mb-3`} role="status">Team deleted.</p>}
        {teams.length === 0 ? (
          <EmptyState title="No teams yet">{access.canCreateTeam ? "Create your team, or ask your captain to add your number." : "Your team shows up here once your captain adds your number."}</EmptyState>
        ) : (
          <>
            <TeamList teams={teams.filter((t) => !t.closed_at)} counts={counts} />
            {teams.some((t) => t.closed_at) && (
              <>
                <h2 className="mb-2.5 mt-7 font-display text-xl font-extrabold capitalize tracking-tight">Closed teams</h2>
                <TeamList teams={teams.filter((t) => t.closed_at)} counts={counts} closed />
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}

function TeamList({
  teams,
  counts,
  closed = false,
}: {
  teams: { id: string; name: string; logo_url: string | null; role: string }[];
  counts: Map<string, number>;
  closed?: boolean;
}) {
  return (
    <ul className={`space-y-2.5 ${closed ? "opacity-70" : ""}`}>
      {teams.map((t) => (
        <li key={t.id}>
          <Link href={`/teams/${t.id}`}
            className="flex items-center gap-3 rounded-[1.25rem] bg-card px-4 py-3.5 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)] transition active:scale-[0.99]">
            <TeamBadge name={t.name} size={44} logoUrl={t.logo_url} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{t.name}</span>
              <span className="text-sm text-muted">{closed ? "Closed" : `${counts.get(t.id) ?? 0} players`}</span>
            </span>
            {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
            <ChevronIcon size={18} className="text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
