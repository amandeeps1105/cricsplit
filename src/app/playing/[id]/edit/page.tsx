import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PhotoPage } from "@/components/PhotoPage";
import { getAvailabilityQuestion } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { AvailabilityForm } from "../AvailabilityForm";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change details" };

/** Captain: change the match he asked about. */
export default async function ChangePlayingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = await getAvailabilityQuestion(await createClient(), id);
  if (!q.found || !q.is_captain || q.state !== "open" || q.match_date < todayIST()) redirect(`/playing/${id}`);
  mustAnswer();
  return (
    <PhotoPage photo="coin" back={`/playing/${id}`} line={q.team_name} title="Change Details">
      <AvailabilityForm teamId={q.team_id} today={todayIST()} saved={{ id: q.id, opponent: q.opponent, venue: q.venue, match_date: q.match_date,
        start_time: q.start_time, needed: q.needed, reply_by: q.reply_by }} />
    </PhotoPage>
  );
}
