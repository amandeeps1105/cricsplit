import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";
import { VerifyPhoneForm } from "./VerifyPhoneForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify your number" };

export default async function VerifyPhonePage({ searchParams }: { searchParams: Promise<{ next?: string; change?: string }> }) {
  const { next, change } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  // Already verified: changing a number has its own screen (email link + new-number code).
  if (data.claims.phone) redirect(change ? "/profile/number" : safeNext(next));
  const changing = false;

  return (
    <>
      <HeroHeader back={changing ? "/profile" : undefined} eyebrow={changing ? "Your account" : "One quick check"} title={changing ? "Change your mobile number" : "Verify your mobile number"} />
      <main className={ui.pageHero}>
        <div className="relative z-10 -mt-20 [&>div]:rounded-[1.75rem] [&>div]:border-0 [&>div]:shadow-[0_18px_40px_-22px_rgb(16_24_40/0.55)]">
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
