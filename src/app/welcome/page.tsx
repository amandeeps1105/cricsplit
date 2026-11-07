import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile";
import { WelcomeForm } from "./WelcomeForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect("/login");

  // Added by a captain before signing up: the profile existed before it was verified.
  const { data: teams } = await supabase.rpc("player_dues");
  const addedByCaptain = Array.isArray(teams) && teams.length > 0;

  return (
    <main className={ui.page}>
      <div className={`${ui.shell} space-y-6`}>
        <Brand href="/dashboard" />
        <div className="space-y-1">
          <h1 className={ui.h1}>Welcome to CricSplit</h1>
          <p className={ui.hint}>One quick step before you start.</p>
        </div>
        <WelcomeForm name={profile.full_name} upi={profile.upi_id ?? ""} addedByCaptain={addedByCaptain} />
      </div>
    </main>
  );
}
