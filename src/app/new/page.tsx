import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, SameNameLine, TeamBadge } from "@/components/kit";
import { PhotoPage } from "@/components/PhotoPage";
import { Steady } from "@/components/Steady";
import { ChevronIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getAvailability, getCreationAccess, getMyTeams, getSameNameLabels } from "@/lib/data";
import { todayIST } from "@/lib/format";
import type { SameName } from "@shared/teams";
import { PausedNotice } from "@/components/PausedNotice";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

/**
 * From the "New match" menu on Home and the bottom bar: straight there with one team, or pick the team first.
 * `do=repeat`: Repeat last match. `do=ask`: Ask who's playing (`team`: for this one). Only teams where he can do it are listed.
 */
export default async function NewMatchChooser({ searchParams }: { searchParams: Promise<{ do?: string; team?: string }> }) {
  const { do: what, team: only } = await searchParams;
  const supabase = await createClient();
  const [{ me, teams: all, managed }, access] = await Promise.all([getMyTeams(supabase), getCreationAccess(supabase)]);

  const sameName = managed.length > 1 ? await getSameNameLabels(supabase, all, me) : undefined;

  if (what === "ask") {
    const mine = access.availabilityOpen ? managed.filter((t) => t.role === "captain" && (!only || t.id === only)) : [];
    const open = mine.length > 0 ? await getAvailability(supabase) : [];
    // 3 matches at a time (the database checks again).
    const free = mine.filter((t) => open.filter((q) => q.team_id === t.id && q.match_date >= todayIST()).length < 3);
    if (mine.length === 1 && free.length === 1) redirect(`/teams/${free[0].id}/playing/new`);
    return (
      <Choose title={free.length > 0 ? "Which Team Are You Asking?" : "Ask Who's Playing"} teams={free} sameName={sameName} to={(id) => `/teams/${id}/playing/new`}>
        {mine.length > 0
          ? <EmptyState title="You've asked about 3 matches">That&apos;s the most at a time. Open one from Home and call it off, or wait until it&apos;s played.</EmptyState>
          : <EmptyState title="Nothing to ask here">Only a team&apos;s captain can ask who&apos;s playing.</EmptyState>}
      </Choose>
    );
  }

  if (!access.canCreateMatch) {
    return (
      <PhotoPage photo="coin" back="/dashboard" title="New Match"><PausedNotice what="match" back="/dashboard" /></PhotoPage>
    );
  }

  if (what === "repeat" && managed.length > 0) {
    const { data } = await supabase.from("teams").select("id, matches(id)").in("id", managed.map((t) => t.id)).limit(1, { referencedTable: "matches" });
    const played = new Set(((data ?? []) as { id: string; matches: { id: string }[] }[]).filter((t) => t.matches.length > 0).map((t) => t.id));
    const teams = managed.filter((t) => played.has(t.id));
    if (managed.length === 1 && teams.length === 1) redirect(`/teams/${teams[0].id}/matches/new?repeat=1`);
    return (
      <Choose title={teams.length > 0 ? "Repeat Which Team's Last Match?" : "Repeat Last Match"} teams={teams} sameName={sameName} to={(id) => `/teams/${id}/matches/new?repeat=1`}>
        <EmptyState title="No match to repeat yet"><Link href="/new" className={ui.link}>Add your first match</Link> and you can repeat it next time.</EmptyState>
      </Choose>
    );
  }

  if (managed.length === 1) redirect(`/teams/${managed[0].id}/matches/new`);
  mustAnswer();
  return (
    <Choose title="Which Team Played?" teams={managed} sameName={sameName} to={(id) => `/teams/${id}/matches/new`}>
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
    <PhotoPage photo="coin" back="/dashboard" label="New Match" title={title}>
      {teams.length === 0 ? children : (
        <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
          {teams.map((t) => (
            <li key={t.id}>
              <Link href={to(t.id)} className="flex min-h-[4.5rem] items-center gap-3.5 py-3 transition active:opacity-70">
                <TeamBadge name={t.name} size={46} logoUrl={t.logo_url} />
                <span className="min-w-0 flex-1 break-words font-semibold">{t.name}<SameNameLine label={sameName?.get(t.id)} /></span>
                <ChevronIcon size={18} className="shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </Steady></ul>
      )}
    </PhotoPage>
  );
}
