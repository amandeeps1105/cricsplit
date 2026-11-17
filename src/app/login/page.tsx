import Link from "next/link";
import type { Metadata } from "next";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { safeNext } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { SIGNUPS_PAUSED } from "@/lib/auth/signups";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

/** What the person was trying to open, so the page can say why they're logging in. */
function purpose(next: string | undefined) {
  if (!next) return null;
  if (/^\/teams\/[^/]+\/pay/.test(next)) return "Log in to pay your dues";
  if (next.startsWith("/matches/")) return "Log in to see this match";
  if (next.startsWith("/teams/")) return "Log in to see your team";
  if (next.startsWith("/payments")) return "Log in to see your payments";
  if (next.startsWith("/profile")) return "Log in to see your profile";
  if (next.startsWith("/new") || next.startsWith("/teams")) return "Log in to carry on";
  return null;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; deleted?: string; failed?: string }> }) {
  const { next, deleted, failed } = await searchParams;
  // Google sign-in came back without a session: refused while sign-ups are paused, or cancelled.
  const googleFailed = failed === "google"
    ? ((await (await createClient()).rpc("signups_open")).data === false ? SIGNUPS_PAUSED : "Google sign-in didn't finish. Please try again.")
    : null;
  return (
    <>
      <HeroHeader back="/" eyebrow={purpose(next) ? "No password needed. You'll go straight back to it" : "No password needed"} title={purpose(next) ?? "Log in"} />
      <main className={ui.pageHero}>
        <div className="relative z-10 -mt-20 [&>div]:rounded-[1.6rem] [&>div]:border-0 [&>div]:shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)]">
          <LoginForm next={safeNext(next)} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
        </div>
        {googleFailed && <p className={`${ui.error} mt-5`} role="alert">{googleFailed}</p>}
        {deleted && (
          <p className={`${ui.success} mt-5`} role="status">
            Your account has been deleted. Thanks for playing.
          </p>
        )}
        <p className={`${ui.hint} mt-5`}>
          Your captain may have already added you. Use the same number they have, and your matches will be waiting.
        </p>
        <p className={`${ui.hint} mt-3`}>
          By continuing you agree to our{" "}
          <Link href="/terms" className={ui.link}>
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className={ui.link}>
            privacy notice
          </Link>
          .
        </p>
      </main>
    </>
  );
}
