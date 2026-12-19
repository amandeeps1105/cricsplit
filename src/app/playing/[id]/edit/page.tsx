import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { getAvailabilityQuestion } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { AvailabilityForm } from "../AvailabilityForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change details" };

/** Captain: change the match he asked about. */
export default async function ChangePlayingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = await getAvailabilityQuestion(await createClient(), id);
  if (!q.found || !q.is_captain || q.state !== "open" || q.match_date < todayIST()) redirect(`/playing/${id}`);
  return (
    <>
      <HeroHeader back={`/playing/${id}`} eyebrow={`Who's playing · ${q.team_name}`} title="Change details" tall={false} />
      <main className={`${ui.page} pt-2`}>
        <AvailabilityForm teamId={q.team_id} today={todayIST()} saved={{ id: q.id, opponent: q.opponent, venue: q.venue, match_date: q.match_date,
          start_time: q.start_time, needed: q.needed, reply_by: q.reply_by }} />
      </main>
    </>
  );
}
