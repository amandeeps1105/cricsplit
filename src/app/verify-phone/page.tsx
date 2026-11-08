import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";
import { VerifyPhoneForm } from "./VerifyPhoneForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify your number" };

export default async function VerifyPhonePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  if (data.claims.phone) redirect(safeNext(next));

  return (
    <>
      <HeroHeader eyebrow="One quick check" title="Verify your mobile number" />
      <main className={ui.pageHero}>
        <div className="relative z-10 -mt-20 [&>div]:rounded-[1.6rem] [&>div]:border-0 [&>div]:shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)]">
          <VerifyPhoneForm next={safeNext(next)} />
        </div>
        <p className={`${ui.hint} mt-5`}>
          Each player has one CricSplit account, tied to their mobile number. If your captain already added you, this links
          you to your matches.
        </p>
      </main>
    </>
  );
}
