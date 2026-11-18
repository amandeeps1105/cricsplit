import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, HeroHeader, TeamBadge } from "@/components/kit";
import { ChevronIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess, getMyTeams } from "@/lib/data";
import { PausedNotice } from "@/components/PausedNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

/** The centre "+" button: straight to a new match, or pick the team first. */
export default async function NewMatchChooser() {
  const supabase = await createClient();
  const [{ managed }, access] = await Promise.all([getMyTeams(supabase), getCreationAccess(supabase)]);
  if (!access.canCreateMatch) {
    return (
      <>
        <HeroHeader back="/dashboard" eyebrow="New match" title="New match" tall={false} />
        <main className={`${ui.page} pt-2`}><PausedNotice what="match" back="/dashboard" /></main>
      </>
    );
  }
  if (managed.length === 1) redirect(`/teams/${managed[0].id}/matches/new`);

  return (
    <>
      <HeroHeader back="/dashboard" eyebrow="New match" title="Which team played?" tall={false} />
      <main className={`${ui.page} pt-2`}>
        {managed.length === 0 ? (
          <EmptyState title="You don't run a team yet">
            {access.canCreateTeam ? <><Link href="/teams/new" className={ui.link}>Create a team</Link> to start adding matches.</> : "Only captains can add matches."}
          </EmptyState>
        ) : (
          <ul className="space-y-2.5">
            {managed.map((t) => (
              <li key={t.id}>
                <Link href={`/teams/${t.id}/matches/new`}
                  className="flex items-center gap-3 rounded-3xl bg-card px-4 py-3.5 border border-line shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)] active:scale-[0.99]">
                  <TeamBadge name={t.name} size={42} logoUrl={t.logo_url} />
                  <span className="flex-1 font-semibold">{t.name}</span>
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
