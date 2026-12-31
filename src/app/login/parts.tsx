import { ui } from "@/components/ui";
import { SIGNUPS_PAUSED } from "@/lib/auth/signups";
import { createClient } from "@/lib/supabase/server";

export type LoginQuery = { next?: string; deleted?: string; failed?: string; ended?: string };

/** What the person was trying to open, so the page can say why they're logging in. */
export function purpose(next: string | undefined) {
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

/** Google sign-in came back without a session: refused while sign-ups are paused, or cancelled. */
export async function googleProblem(failed: string | undefined) {
  if (failed !== "google") return null;
  return (await (await createClient()).rpc("signups_open")).data === false ? SIGNUPS_PAUSED : "Google sign-in didn't finish. Please try again.";
}

/** Why he's here, above the form: Google didn't finish, he was logged out, or his account is gone. */
export function LoginNotes({ googleFailed, ended, deleted }: { googleFailed: string | null; ended?: string; deleted?: string }) {
  return (
    <>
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
    </>
  );
}
