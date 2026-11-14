import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createTeam } from "@/lib/actions/teams";
import { PausedNotice } from "@/components/PausedNotice";
import { createClient } from "@/lib/supabase/server";
import { getCreationAccess } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New team" };

export default async function NewTeamPage() {
  const { canCreateTeam, teamsOpen, teamsBlocked } = await getCreationAccess(await createClient());
  return (
    <>
      <TopBar back="/dashboard" title="New team" />
      <main className={ui.page}>
        {!canCreateTeam ? <PausedNotice what="team" back="/dashboard" blocked={teamsOpen && teamsBlocked} /> : (<>
        <h1 className={`${ui.h1} mb-2`}>Start a team</h1>
        <p className={`${ui.hint} mb-6`}>You'll be the captain. Next, you'll add your squad by mobile number.</p>
        <ActionForm action={createTeam} className={`${ui.card} space-y-4 p-5`}>
          <div>
            <label htmlFor="name" className={ui.label}>Team name</label>
            <input id="name" name="name" className={ui.input} placeholder="Office XI" maxLength={60} autoFocus required />
          </div>
          <SubmitButton pending="Creating…">Create team</SubmitButton>
        </ActionForm>
        </>)}
      </main>
    </>
  );
}
