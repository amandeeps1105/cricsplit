import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { getCreationAccess, getMe, getTeam, roleOf } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { AvailabilityForm } from "@/app/playing/[id]/AvailabilityForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask who's playing" };

/** Captain only, while the admin's switch is on (W28). The database checks both again. */
export default async function AskPlayingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [team, me, access] = await Promise.all([getTeam(supabase, id), getMe(supabase), getCreationAccess(supabase)]);
  if (!team) notFound();
  if (!access.availabilityOpen || roleOf(team, me) !== "captain" || team.closed_at) redirect(`/teams/${id}`);
  return (
    <>
      <HeroHeader back={`/teams/${id}`} eyebrow={team.name} title="Ask who's playing" tall={false} />
      <main className={`${ui.page} pt-2`}>
        <AvailabilityForm teamId={id} today={todayIST()} />
      </main>
    </>
  );
}
