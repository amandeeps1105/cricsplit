import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PlayerPicker } from "@/components/PlayerPicker";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMatch, getMatchDetail, getRoster } from "@/lib/data";
import { updateMatchPlayers } from "@/lib/actions/matches";
import { HINTS, LIMITS } from "@shared/text-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit match" };

export default async function EditMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const match = await getMatch(supabase, id);
  if (!match) notFound();
  if (match.status !== "draft") redirect(`/matches/${id}`);
  const [roster, detail] = await Promise.all([getRoster(supabase, match.team_id), getMatchDetail(supabase, id)]);
  const playing = new Set(detail.participants.map((p) => p.player_id));
  // Active members, plus anyone already in this match even if they've since left.
  const players = roster
    .filter((r) => r.member_status === "active" || playing.has(r.player_id))
    .map((r) => ({ id: r.player_id, name: r.full_name }));

  return (
    <>
      <HeroHeader back={`/matches/${id}`} eyebrow="Edit match" title={match.opponent ? `vs ${match.opponent}` : "Match"} tall={false} />
      <main className={`${ui.page} pt-2`}>
        <ActionForm action={updateMatchPlayers} className="space-y-5">
          <input type="hidden" name="match" value={id} />
          <input type="hidden" name="team" value={match.team_id} />
          <div className={`${ui.card} grid gap-4 p-4 sm:grid-cols-2`}>
            <div>
              <label htmlFor="opponent" className={ui.label}>Opponent</label>
              <input id="opponent" name="opponent" defaultValue={match.opponent ?? ""} className={ui.input} maxLength={LIMITS.opponent} required />
              <p className={`${ui.hint} mt-1`}>{HINTS.teamName}</p>
            </div>
            <div>
              <label htmlFor="date" className={ui.label}>Date</label>
              <input id="date" name="date" type="date" defaultValue={match.match_date} className={ui.input} required />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="venue" className={ui.label}>Ground</label>
              <input id="venue" name="venue" defaultValue={match.venue ?? ""} className={ui.input} maxLength={LIMITS.ground} required />
              <p className={`${ui.hint} mt-1`}>{HINTS.ground}</p>
            </div>
          </div>
          <div className={`${ui.card} p-4`}>
            <PlayerPicker players={players} initial={[...playing]} />
            <p className={`${ui.hint} mt-3`}>Expenses split among everyone update automatically when you change who played.</p>
          </div>
          <SubmitButton>Save changes</SubmitButton>
        </ActionForm>
      </main>
    </>
  );
}
