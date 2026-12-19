import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PlayerPicker } from "@/components/PlayerPicker";
import { RepeatMatch } from "./RepeatCosts";
import { HeroHeader } from "@/components/kit";
import { ChevronIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getAvailabilityQuestion, getCreationAccess, getMe, getRoster, getTeam } from "@/lib/data";
import { PausedNotice } from "@/components/PausedNotice";
import { createMatch } from "@/lib/actions/matches";
import { todayIST } from "@/lib/format";
import { HINTS, LIMITS } from "@shared/text-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

export default async function NewMatchPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ repeat?: string; from?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [team, access, me] = await Promise.all([getTeam(supabase, id), getCreationAccess(supabase), getMe(supabase)]);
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
  const { data: last } = await supabase.from("matches").select("id, opponent, venue, match_date, match_participants(player_id)")
    .eq("team_id", id).order("match_date", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const active = new Set(players.map((p) => p.id));
  const lastPlayers = ((last?.match_participants ?? []) as { player_id: string }[]).map((p) => p.player_id).filter((p) => active.has(p));
  // "Repeat last match" (19 Dec 2026): the ground and the costs Everyone shared, too. Never waivers, reduced fees, who
  // paid, food for some players, or anything added after the match was archived.
  const repeat = query.repeat === "1" && !query.from && !!last;
  // From "Who's playing" (W28): its details, and the In players ticked. Only a question of this team that is still open.
  const asked = query.from ? await getAvailabilityQuestion(supabase, query.from) : null;
  const from = asked?.found && asked.team_id === id && asked.state === "open" && asked.is_manager ? asked : null;
  const { data: lastCosts } = repeat
    ? await supabase.from("expenses").select("id, category, description, amount_paise").eq("match_id", last.id).eq("split_type", "all")
        .is("adjustment_id", null).is("cover_for", null).order("created_at").order("id").limit(20)
    : { data: null };
  const picker = {
    players, initial: from ? from.players.filter((p) => p.answer === "in").map((p) => p.player_id) : lastPlayers.length ? lastPlayers : players.map((p) => p.id),
    last: lastPlayers.length ? { ids: lastPlayers, label: last?.opponent ? `vs ${last.opponent}` : "last match" } : undefined,
  };

  return (
    <>
      <HeroHeader back={from ? `/playing/${from.id}` : `/teams/${id}`} eyebrow={`New match · ${team.name}`} title={repeat ? "Repeat last match" : "Who played, and where?"} tall={false} />
      <main className={`${ui.page} pt-2`}>
        {last && !repeat && !from && (
          <Link href={`/teams/${id}/matches/new?repeat=1`} className={`${ui.card} mb-5 flex items-center justify-between gap-3 px-4 py-3`}>
            <span>
              <span className="block font-semibold">Repeat last match</span>
              <span className="block text-sm text-muted">Same players, ground and shared costs</span>
            </span>
            <ChevronIcon size={18} />
          </Link>
        )}
        <ActionForm key={from ? from.id : repeat ? "repeat" : "new"} action={createMatch} keep className="space-y-5">
          <input type="hidden" name="team" value={id} />
          {from && <input type="hidden" name="question" value={from.id} />}
          {from && (
            <p className="rounded-2xl bg-turf px-4 py-3 text-sm font-medium text-pitch" role="note">
              Everyone who said In is ticked. Untick anyone who didn&apos;t turn up, and tick anyone who did.
            </p>
          )}
          <div className={`${ui.card} grid gap-4 p-4 sm:grid-cols-2`}>
            <div>
              <label htmlFor="opponent" className={ui.label}>Opponent</label>
              <input id="opponent" name="opponent" className={ui.input} placeholder="Home XI" defaultValue={from?.opponent} maxLength={LIMITS.opponent} required />
              <p className={`${ui.hint} mt-1`}>{HINTS.teamName}</p>
            </div>
            <div>
              <label htmlFor="date" className={ui.label}>Date</label>
              <input id="date" name="date" type="date" defaultValue={from?.match_date ?? todayIST()} className={ui.input} required />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="venue" className={ui.label}>Ground</label>
              <input id="venue" name="venue" className={ui.input} placeholder="Sector 21 ground" defaultValue={from ? from.venue : repeat ? last.venue ?? "" : undefined} maxLength={LIMITS.ground} required />
              <p className={`${ui.hint} mt-1`}>{HINTS.ground}</p>
            </div>
          </div>
          {repeat && lastCosts?.length
            ? <RepeatMatch {...picker} costs={lastCosts} paidBy={me ?? team.captain_id} />
            : <div className={`${ui.card} p-4`}><PlayerPicker {...picker} /></div>}
          <SubmitButton pending="Creating…">Create match</SubmitButton>
          <p className={`${ui.hint} text-center`}>
            {repeat && lastCosts?.length
              ? "Next you can add food or other costs. Nobody owes anything until you finalize."
              : "Next you'll add the ground fee, balls, food and any other costs."}
          </p>
        </ActionForm>
      </main>
    </>
  );
}
