import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";
import { getMyProfile } from "@/lib/profile";
import { WelcomeForm } from "./WelcomeForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect("/login");
  const { data: hold } = await supabase.rpc("my_hold");
  if (Array.isArray(hold) && hold.length > 0) redirect("/on-hold");

  // Added by a captain before signing up: the profile existed before it was verified.
  const { data: teams } = await supabase.rpc("player_dues");
  const addedByCaptain = Array.isArray(teams) && teams.length > 0;

  return (
    <>
      <HeroHeader eyebrow="One quick step" title="Welcome to CricSplit" />
      <main className={ui.pageHero}>
        <div className="relative z-10 -mt-20 [&>form]:rounded-[1.75rem] [&>form]:border-0 [&>form]:shadow-[0_18px_40px_-22px_rgb(16_24_40/0.55)]">
          <WelcomeForm name={profile.full_name} upi={profile.upi_full ?? ""} addedByCaptain={addedByCaptain} next={safeNext(next)} />
        </div>
      </main>
    </>
  );
}
