import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { MatchFields } from "@/components/MatchFields";
import { PhotoPage } from "@/components/PhotoPage";
import { RepeatMatch } from "./RepeatCosts";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getAvailabilityQuestion, getCreationAccess, getMe, getRoster, getTeam } from "@/lib/data";
import { PausedNotice } from "@/components/PausedNotice";
import { createMatch } from "@/lib/actions/matches";
import { todayIST } from "@/lib/format";
import { mustAnswer } from "@/lib/server/answered";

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
      <PhotoPage photo="coin" back={`/teams/${id}`} line={team.name} title="New Match">
        <PausedNotice what="match" back={`/teams/${id}`} />
      </PhotoPage>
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

  const fields = {
    teamName: team.name, picker,
    match: { opponent: from?.opponent, date: from?.match_date ?? todayIST(), venue: from ? from.venue : repeat ? last.venue ?? "" : undefined },
  };
  const withCosts = repeat && !!lastCosts?.length;

  mustAnswer();
  return (
    <PhotoPage photo="coin" back={from ? `/playing/${from.id}` : `/teams/${id}`} line={team.name} title={repeat ? "Repeat Last Match" : "New Match"}
      actions={last && !repeat && !from && (
        <Link href={`/teams/${id}/matches/new?repeat=1`} className={ui.photoPill}>Repeat last match</Link>
      )}>
      <ActionForm key={from ? from.id : repeat ? "repeat" : "new"} action={createMatch} keep className="">
        <input type="hidden" name="team" value={id} />
        {from && <input type="hidden" name="question" value={from.id} />}
        {from && (
          <p className={`${ui.success} mb-4`} role="note">
            Everyone who said In is ticked. Untick anyone who didn&apos;t turn up, and tick anyone who did.
          </p>
        )}
        {withCosts ? <RepeatMatch {...fields} costs={lastCosts} paidBy={me ?? team.captain_id} /> : <MatchFields {...fields} />}
        <div className="mt-6 mb-3"><SubmitButton pending="Creating…">Create match</SubmitButton></div>
        <p className={`${ui.hint} mb-3 text-center text-balance`}>
          {withCosts
            ? "Next you can add food or other costs. Nobody owes anything until you finalize."
            : "Next you add the costs: ground fee, balls, food and any others. Nobody owes anything yet."}
        </p>
      </ActionForm>
    </PhotoPage>
  );
}
