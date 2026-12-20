import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createTeam } from "@/lib/actions/teams";
import { PausedNotice } from "@/components/PausedNotice";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess } from "@/lib/data";
import { HINTS, LIMITS } from "@shared/text-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New team" };

export default async function NewTeamPage() {
  const { canCreateTeam, teamsOpen, teamsBlocked, runsTeam } = await getCreationAccess(await createClient());
  return (
    <>
      <HeroHeader back="/dashboard" eyebrow="New team" title="Start a team" tall={false} />
      <main className={`${ui.page} pt-2`}>
        {!canCreateTeam ? <PausedNotice what="team" back="/dashboard" blocked={teamsOpen && teamsBlocked} runsTeam={teamsOpen && runsTeam} /> : (<>
        <p className={`${ui.hint} mb-5`}>You&apos;ll be the captain. Next, you&apos;ll add your squad by mobile number.</p>
        <ActionForm action={createTeam} className={`${ui.card} space-y-4 p-5`}>
          <div>
            <label htmlFor="name" className={ui.label}>Team name</label>
            <input id="name" name="name" className={ui.input} placeholder="Office XI" maxLength={LIMITS.teamName} autoFocus required />
            <p className={`${ui.hint} mt-1`}>{HINTS.teamName}</p>
          </div>
          <SubmitButton pending="Creating…">Create team</SubmitButton>
        </ActionForm>
        </>)}
      </main>
    </>
  );
}
