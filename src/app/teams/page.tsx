import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState, HeroHeader, TeamBadge } from "@/components/kit";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { TabBar } from "@/components/TabBar";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyTeams } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage() {
  const supabase = await createClient();
  const [{ teams, managed }, { data: members }] = await Promise.all([
    getMyTeams(supabase),
    supabase.from("team_members").select("team_id, status"),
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
        action={
          <Link href="/teams/new" className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-bold capitalize text-turf-deep shadow-sm active:scale-95">
            <PlusIcon size={16} /> New team
          </Link>
        }
      />
      <main className={`${ui.pageHero} pt-5`}>
        {teams.length === 0 ? (
          <EmptyState title="No teams yet">Create your team, or ask your captain to add your number.</EmptyState>
        ) : (
          <ul className="space-y-2.5">
            {teams.map((t) => (
              <li key={t.id}>
                <Link href={`/teams/${t.id}`}
                  className="flex items-center gap-3 rounded-[1.25rem] bg-white px-4 py-3.5 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)] transition active:scale-[0.99]">
                  <TeamBadge name={t.name} size={44} logoUrl={t.logo_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{t.name}</span>
                    <span className="text-sm text-muted">{counts.get(t.id) ?? 0} players</span>
                  </span>
                  {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
                  <ChevronIcon size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <TabBar canCreateMatch={managed.length > 0} />
    </>
  );
}
