import { Steady } from "@/components/Steady";
import type { Metadata } from "next";
import { BackLink } from "@/components/BackButton";
import { Ground, GroundSheet } from "@/components/Ground";
import { GroundPreload } from "@/components/GroundPreload";
import { ui } from "@/components/ui";
import { safeNext } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { SIGNUPS_PAUSED } from "@/lib/auth/signups";
import { LoginForm } from "./LoginForm";
import { LoginLegal } from "./LoginLegal";
import { mustAnswer } from "@/lib/server/answered";

export const metadata: Metadata = { title: "Log in" };

/** What the person was trying to open, so the page can say why they're logging in. */
function purpose(next: string | undefined) {
  if (!next) return null;
  if (/^\/teams\/[^/]+\/pay/.test(next)) return "Log in to pay your dues";
  if (next.startsWith("/matches/")) return "Log in to see this match";
  if (next.startsWith("/playing/")) return "Log in to say if you're playing";
  if (next.startsWith("/join/")) return "Log in to join your team";
  if (/^\/teams\/new(\?|$)/.test(next)) return "Log in to start a team";
  if (next.startsWith("/teams/")) return "Log in to see your team";
  if (next.startsWith("/payments")) return "Log in to see your payments";
  if (next.startsWith("/profile")) return "Log in to see your profile";
  if (next.startsWith("/new") || next.startsWith("/teams")) return "Log in to carry on";
  return null;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; deleted?: string; failed?: string; ended?: string }> }) {
  const { next, deleted, failed, ended } = await searchParams;
  // Google sign-in came back without a session: refused while sign-ups are paused, or cancelled.
  const googleFailed = failed === "google"
    ? ((await (await createClient()).rpc("signups_open")).data === false ? SIGNUPS_PAUSED : "Google sign-in didn't finish. Please try again.")
    : null;
  const why = purpose(next);
  mustAnswer();
  return (
    <>
    <GroundPreload photo="aerial" />
    <Ground photo="aerial" height={153.85} room={83} top={<>
      <header className="mx-auto w-full max-w-lg px-4 pt-[max(1.125rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-h-[2.875rem] items-center"><BackLink href="/" className="sky-btn" /></div>
        <div className="px-1.5 pt-3.5">
          <h1 className="break-words font-display text-[min(2.625rem,11.5cqw)] font-medium leading-[1.08] !tracking-[-0.045em]">{why ?? "Log In"}</h1>
          <p className="mt-1.5 text-[17px] font-medium leading-snug text-ink/85">{why ? "No password needed. You'll go straight back to it." : "No password needed."}</p>
        </div>
      </header>
      <div aria-hidden className="h-[calc(var(--u)*92-190px)] shrink-0" />
      </>}>
      <GroundSheet>
        <main className="mx-auto w-full max-w-lg px-4 pb-14 sm:px-6"><Steady>
          {googleFailed && <p className={`${ui.error} mb-5`} role="alert">{googleFailed}</p>}
          {ended && (
            <p className={`${ui.success} mb-5`} role="status">
              You were logged out here: you logged in somewhere newer (one browser and one app at a time), your login details
              changed, or someone logged out everywhere. Log in again to carry on.
            </p>
          )}
          {deleted && (
            <p className={`${ui.success} mb-5`} role="status">
              Your account has been deleted. Thanks for playing.
            </p>
          )}
          <LoginForm next={safeNext(next)} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
          <LoginLegal />
        </Steady></main>
      </GroundSheet>
    </Ground>
    </>
  );
}
