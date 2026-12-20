import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, HeroHeader, SameNameLine, TeamBadge } from "@/components/kit";
import { ChevronIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getAvailability, getCreationAccess, getMyTeams, getSameNameLabels } from "@/lib/data";
import { todayIST } from "@/lib/format";
import type { SameName } from "@shared/teams";
import { PausedNotice } from "@/components/PausedNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

/**
 * From the "New match" menu on Home and the bottom bar: straight there with one team, or pick the team first.
 * `do=repeat`: Repeat last match. `do=ask`: Ask who's playing. Only teams where he can do it are listed.
 */
export default async function NewMatchChooser({ searchParams }: { searchParams: Promise<{ do?: string }> }) {
  const { do: what } = await searchParams;
  const supabase = await createClient();
  const [{ me, teams: all, managed }, access] = await Promise.all([getMyTeams(supabase), getCreationAccess(supabase)]);

  const sameName = managed.length > 1 ? await getSameNameLabels(supabase, all, me) : undefined;

  if (what === "ask") {
    const mine = access.availabilityOpen ? managed.filter((t) => t.role === "captain") : [];
    const open = mine.length > 0 ? await getAvailability(supabase) : [];
    // 3 matches at a time (the database checks again).
    const free = mine.filter((t) => open.filter((q) => q.team_id === t.id && q.match_date >= todayIST()).length < 3);
    if (mine.length === 1 && free.length === 1) redirect(`/teams/${free[0].id}/playing/new`);
    return (
      <Choose title={free.length > 0 ? "Which team are you asking?" : "Ask who's playing"} teams={free} sameName={sameName} to={(id) => `/teams/${id}/playing/new`}>
        {mine.length > 0
          ? <EmptyState title="You've asked about 3 matches">That&apos;s the most at a time. Open one from Home and call it off, or wait until it&apos;s played.</EmptyState>
          : <EmptyState title="Nothing to ask here">Only a team&apos;s captain can ask who&apos;s playing.</EmptyState>}
      </Choose>
    );
  }

  if (!access.canCreateMatch) {
    return (
      <>
        <HeroHeader back="/dashboard" eyebrow="New match" title="New match" tall={false} />
        <main className={`${ui.page} pt-2`}><PausedNotice what="match" back="/dashboard" /></main>
      </>
    );
  }

  if (what === "repeat" && managed.length > 0) {
    const { data } = await supabase.from("teams").select("id, matches(id)").in("id", managed.map((t) => t.id)).limit(1, { referencedTable: "matches" });
    const played = new Set(((data ?? []) as { id: string; matches: { id: string }[] }[]).filter((t) => t.matches.length > 0).map((t) => t.id));
    const teams = managed.filter((t) => played.has(t.id));
    if (managed.length === 1 && teams.length === 1) redirect(`/teams/${teams[0].id}/matches/new?repeat=1`);
    return (
      <Choose title={teams.length > 0 ? "Repeat which team's last match?" : "Repeat last match"} teams={teams} sameName={sameName} to={(id) => `/teams/${id}/matches/new?repeat=1`}>
        <EmptyState title="No match to repeat yet"><Link href="/new" className={ui.link}>Add your first match</Link> and you can repeat it next time.</EmptyState>
      </Choose>
    );
  }

  if (managed.length === 1) redirect(`/teams/${managed[0].id}/matches/new`);
  return (
    <Choose title="Which team played?" teams={managed} sameName={sameName} to={(id) => `/teams/${id}/matches/new`}>
      <EmptyState title="You don't run a team yet">
        {access.canCreateTeam ? <><Link href="/teams/new" className={ui.link}>Create a team</Link> to start adding matches.</>
          : access.canAskForTeam ? <><Link href="/teams/new" className={ui.link}>Ask to start a team</Link> to add matches.</> : "Only captains can add matches."}
      </EmptyState>
    </Choose>
  );
}

/** The team list, or `children` when there is none. */
function Choose({ title, teams, sameName, to, children }: {
  title: string; teams: { id: string; name: string; logo_url: string | null }[]; sameName?: Map<string, SameName>; to: (id: string) => string; children: React.ReactNode;
}) {
  return (
    <>
      <HeroHeader back="/dashboard" eyebrow="New match" title={title} tall={false} />
      <main className={`${ui.page} pt-2`}>
        {teams.length === 0 ? children : (
          <ul className="space-y-2.5">
            {teams.map((t) => (
              <li key={t.id}>
                <Link href={to(t.id)}
                  className="flex items-center gap-3 rounded-3xl bg-card px-4 py-3.5 border border-line shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)] active:scale-[0.99]">
                  <TeamBadge name={t.name} size={42} logoUrl={t.logo_url} />
                  <span className="min-w-0 flex-1 font-semibold">{t.name}<SameNameLine label={sameName?.get(t.id)} /></span>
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
