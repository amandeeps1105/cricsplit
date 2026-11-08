import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, TeamBadge, TopBar } from "@/components/kit";
import { ChevronIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyTeams } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

/** The centre "+" button: straight to a new match, or pick the team first. */
export default async function NewMatchChooser() {
  const supabase = await createClient();
  const { managed } = await getMyTeams(supabase);
  if (managed.length === 1) redirect(`/teams/${managed[0].id}/matches/new`);

  return (
    <>
      <TopBar back="/dashboard" title="New match" />
      <main className={ui.page}>
        <h1 className={`${ui.h1} mb-5`}>Which team played?</h1>
        {managed.length === 0 ? (
          <EmptyState title="You don't run a team yet">
            <Link href="/teams/new" className={ui.link}>Create a team</Link> to start adding matches.
          </EmptyState>
        ) : (
          <ul className="space-y-2.5">
            {managed.map((t) => (
              <li key={t.id}>
                <Link href={`/teams/${t.id}/matches/new`}
                  className="flex items-center gap-3 rounded-[1.25rem] bg-white px-4 py-3.5 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)] active:scale-[0.99]">
                  <TeamBadge name={t.name} size={42} logoUrl={t.logo_url} />
                  <span className="flex-1 font-bold">{t.name}</span>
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
