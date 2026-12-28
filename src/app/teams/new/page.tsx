import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PhotoPage } from "@/components/PhotoPage";
import { ui } from "@/components/ui";
import { createTeam } from "@/lib/actions/teams";
import { PausedNotice } from "@/components/PausedNotice";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess } from "@/lib/data";
import type { TeamStart } from "@shared/team-requests";
import { HINTS, LIMITS } from "@shared/text-rules";
import { RequestTeam } from "./RequestTeam";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New team" };

export default async function NewTeamPage() {
  const supabase = await createClient();
  const [{ canCreateTeam, canAskForTeam, teamsBlocked, runsTeam }, { data }, { data: max }] = await Promise.all([
    getCreationAccess(supabase), supabase.rpc("my_team_start"), supabase.rpc("default_team_max"),
  ]);
  const start = (data ?? null) as TeamStart | null;
  const asks = !canCreateTeam && canAskForTeam && !!start;
  mustAnswer();
  return (
    <PhotoPage photo={asks ? "aerial-short" : "aerial"} start={<BackButton fallback="/teams" />} title="Start a Team">
      {canCreateTeam ? (
        <ActionForm action={createTeam} className="space-y-5">
          <div><Steady>
            <label htmlFor="name" className={ui.label}>Team name</label>
            <input id="name" name="name" className={ui.input} placeholder="Office XI" maxLength={LIMITS.teamName} autoFocus required
              defaultValue={start?.state === "approved" ? start.team_name : undefined} />
            <p className={`${ui.hint} mt-1.5`}>{HINTS.teamName}</p>
            <p className={`${ui.hint} mt-2`}>
              {start?.state === "approved" && "Your request was approved. "}You&apos;ll be the captain. Next, you&apos;ll add your squad by mobile number.
            </p>
          </Steady></div>
          <SubmitButton pending="Creating…">Create team</SubmitButton>
        </ActionForm>
      ) : asks ? <RequestTeam start={start} maxPlayers={(max as number | null) ?? 30} />
        : <PausedNotice what="team" back="/dashboard" blocked={teamsBlocked} runsTeam={runsTeam} />}
    </PhotoPage>
  );
}
