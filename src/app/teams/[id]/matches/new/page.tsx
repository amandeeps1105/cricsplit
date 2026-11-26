import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PlayerPicker } from "@/components/PlayerPicker";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess, getRoster, getTeam } from "@/lib/data";
import { PausedNotice } from "@/components/PausedNotice";
import { createMatch } from "@/lib/actions/matches";
import { todayIST } from "@/lib/format";
import { HINTS, LIMITS } from "@shared/text-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

export default async function NewMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [team, access] = await Promise.all([getTeam(supabase, id), getCreationAccess(supabase)]);
  if (!team) notFound();
  if (!access.canCreateMatch) {
    return (
      <>
        <HeroHeader back={`/teams/${id}`} eyebrow={team.name} title="New match" tall={false} />
        <main className={`${ui.page} pt-2`}><PausedNotice what="match" back={`/teams/${id}`} /></main>
      </>
    );
  }
  const players = (await getRoster(supabase, id))
    .filter((r) => r.member_status === "active")
    .map((r) => ({ id: r.player_id, name: r.full_name, avatar: r.avatar_url }));
  // Who played the team's latest match, for "Same as last match".
  const { data: last } = await supabase.from("matches").select("id, opponent, match_date, match_participants(player_id)")
    .eq("team_id", id).order("match_date", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const active = new Set(players.map((p) => p.id));
  const lastPlayers = ((last?.match_participants ?? []) as { player_id: string }[]).map((p) => p.player_id).filter((p) => active.has(p));

  return (
    <>
      <HeroHeader back={`/teams/${id}`} eyebrow={`New match · ${team.name}`} title="Who played, and where?" tall={false} />
      <main className={`${ui.page} pt-2`}>
        <ActionForm action={createMatch} className="space-y-5">
          <input type="hidden" name="team" value={id} />
          <div className={`${ui.card} grid gap-4 p-4 sm:grid-cols-2`}>
            <div>
              <label htmlFor="opponent" className={ui.label}>Opponent</label>
              <input id="opponent" name="opponent" className={ui.input} placeholder="Home XI" maxLength={LIMITS.opponent} required />
              <p className={`${ui.hint} mt-1`}>{HINTS.teamName}</p>
            </div>
            <div>
              <label htmlFor="date" className={ui.label}>Date</label>
              <input id="date" name="date" type="date" defaultValue={todayIST()} className={ui.input} required />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="venue" className={ui.label}>Ground</label>
              <input id="venue" name="venue" className={ui.input} placeholder="Sector 21 ground" maxLength={LIMITS.ground} required />
              <p className={`${ui.hint} mt-1`}>{HINTS.ground}</p>
            </div>
          </div>
          <div className={`${ui.card} p-4`}>
            <PlayerPicker players={players} initial={lastPlayers.length ? lastPlayers : players.map((p) => p.id)}
              last={lastPlayers.length ? { ids: lastPlayers, label: last?.opponent ? `vs ${last.opponent}` : "last match" } : undefined} />
          </div>
          <SubmitButton pending="Creating…">Create match</SubmitButton>
          <p className={`${ui.hint} text-center`}>Next you'll add the ground fee, balls, food and any other costs.</p>
        </ActionForm>
      </main>
    </>
  );
}
