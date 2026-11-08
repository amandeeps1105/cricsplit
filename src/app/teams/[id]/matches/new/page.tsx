import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PlayerPicker } from "@/components/PlayerPicker";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getRoster, getTeam } from "@/lib/data";
import { createMatch } from "@/lib/actions/matches";
import { todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New match" };

export default async function NewMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const team = await getTeam(supabase, id);
  if (!team) notFound();
  const players = (await getRoster(supabase, id))
    .filter((r) => r.member_status === "active")
    .map((r) => ({ id: r.player_id, name: r.full_name }));

  return (
    <>
      <TopBar back={`/teams/${id}`} title="New match" />
      <main className={ui.page}>
        <h1 className={`${ui.h1} mb-5`}>Who played, and where?</h1>
        <ActionForm action={createMatch} className="space-y-5">
          <input type="hidden" name="team" value={id} />
          <div className={`${ui.card} grid gap-4 p-4 sm:grid-cols-2`}>
            <div>
              <label htmlFor="opponent" className={ui.label}>Opponent</label>
              <input id="opponent" name="opponent" className={ui.input} placeholder="Home XI" maxLength={80} />
            </div>
            <div>
              <label htmlFor="date" className={ui.label}>Date</label>
              <input id="date" name="date" type="date" defaultValue={todayIST()} className={ui.input} required />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="venue" className={ui.label}>Ground <span className="font-normal text-muted">(optional)</span></label>
              <input id="venue" name="venue" className={ui.input} placeholder="Sector 21 ground" maxLength={120} />
            </div>
          </div>
          <div className={`${ui.card} p-4`}>
            <PlayerPicker players={players} initial={players.map((p) => p.id)} />
          </div>
          <SubmitButton pending="Creating…">Create match</SubmitButton>
          <p className={`${ui.hint} text-center`}>Next you'll add the ground fee, balls, food and any other costs.</p>
        </ActionForm>
      </main>
    </>
  );
}
