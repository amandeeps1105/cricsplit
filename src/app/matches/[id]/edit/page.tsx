import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { MatchFields } from "@/components/MatchFields";
import { PhotoPage } from "@/components/PhotoPage";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMatch, getMatchDetail, getRoster, getTeam } from "@/lib/data";
import { updateMatchPlayers } from "@/lib/actions/matches";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit match" };

export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const match = await getMatch(supabase, id);
  if (!match) notFound();
  if (match.status !== "draft") redirect(`/matches/${id}`);
  const [roster, detail, team] = await Promise.all([getRoster(supabase, match.team_id), getMatchDetail(supabase, id), getTeam(supabase, match.team_id)]);
  const playing = new Set(detail.participants.map((p) => p.player_id));
  // Active members, plus anyone already in this match even if they've since left.
  const players = roster
    .filter((r) => r.member_status === "active" || playing.has(r.player_id))
    .map((r) => ({ id: r.player_id, name: r.full_name, avatar: r.avatar_url }));

  mustAnswer();
  return (
    <PhotoPage photo="coin" back={`/matches/${id}`} line={match.opponent ? `vs ${match.opponent}` : team?.name} title="Edit Match">
      <ActionForm action={updateMatchPlayers} keep className="">
        <input type="hidden" name="match" value={id} />
        <input type="hidden" name="team" value={match.team_id} />
        <MatchFields teamName={team?.name ?? "Your team"} match={{ opponent: match.opponent ?? "", date: match.match_date, venue: match.venue ?? "" }}
          picker={{ players, initial: [...playing] }} />
        <p className={`${ui.hint} mt-5 text-center text-balance`}>Expenses split among everyone update automatically when you change who played.</p>
        <div className="mb-3 mt-4"><SubmitButton>Save changes</SubmitButton></div>
      </ActionForm>
    </PhotoPage>
  );
}
