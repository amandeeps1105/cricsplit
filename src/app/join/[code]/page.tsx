import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { TeamBadge } from "@/components/kit";
import { PhotoPage } from "@/components/PhotoPage";
import { PageNote } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { askToJoin } from "@/lib/actions/join";
import { longDate } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Join a team",
  robots: { index: false, follow: false },
  // The address is the key to asking: other sites never see it.
  referrer: "no-referrer",
};

type Info =
  | { found: false }
  | { found: true; team_name: string; logo_url: string | null; state: "open" | "pending" | "member" | "declined"; team_id?: string; again_at?: string };

/**
 * A team's join link (W27), posted by the captain in the team's WhatsApp group. Anyone with the link sees the team's
 * name and logo, nothing else. Opening it does nothing by itself: the player logs in and taps Ask to join, and the
 * captain approves.
 */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const valid = /^[A-Za-z0-9_-]{20,40}$/.test(code);
  const here = `/join/${code}`;
  const [{ data, error }, { data: claims }] = await Promise.all([
    valid ? supabase.rpc("join_link_info", { p_token: code }) : Promise.resolve({ data: null, error: null }),
    supabase.auth.getClaims(),
  ]);
  // Couldn't ask the database: an error page with "try again", not "this link is dead".
  if (error) throw new Error("Could not check the join link");
  const info = (data ?? { found: false }) as Info;
  const signedIn = !!claims?.claims?.sub;

  if (info.found && signedIn) {
    const [profile, { data: hold }] = await Promise.all([getMyProfile(supabase), supabase.rpc("my_hold")]);
    if (Array.isArray(hold) && hold.length > 0) redirect("/on-hold");
    // New here: name and consent first, so the captain sees who's asking. Then straight back.
    if (profile && !profile.history_consent_at) redirect(`/welcome?next=${encodeURIComponent(here)}`);
    if (info.state === "member" && info.team_id) redirect(`/teams/${info.team_id}`);
  }

  mustAnswer();
  return (
    <PhotoPage photo="aerial-low" label="Team invite" title={info.found ? "Join Your Team" : "This Link Doesn't Work"}>
        <div className={`${ui.card} p-6 text-center`}>
          {!info.found ? (
            <>
              <p className="font-semibold">It has expired or was switched off.</p>
              <p className={`${ui.hint} mt-2`}>Join links work for 7 days. Ask your captain to share a new one, or to add your mobile number.</p>
              <Link href={signedIn ? "/dashboard" : "/"} className={`${ui.buttonGhost} mt-5`}>Go to CricSplit</Link>
            </>
          ) : (
            <>
              <div className="flex justify-center"><TeamBadge name={info.team_name} logoUrl={info.logo_url} size={84} /></div>
              <p className="mt-4 break-words text-[1.75rem] font-light leading-tight tracking-[-0.04em]" data-testid="join-team">{info.team_name}</p>
              {info.state === "pending" ? (
                <p className={`${ui.success} mt-5`} role="status">
                  Request sent. You&apos;ll get a notification here once the captain answers.
                </p>
              ) : info.state === "declined" ? (
                <p className={`${ui.hint} mt-4`} role="status">
                  The captain didn&apos;t accept your last request.
                  {info.again_at ? ` You can ask again from ${longDate(istDate(info.again_at))}.` : ""}
                </p>
              ) : signedIn ? (
                <>
                  <p className={`${ui.hint} mt-2`}>The captain sees your name and photo, and only part of your number, then lets you in.</p>
                  <ActionForm action={askToJoin} className="mt-5 space-y-3">
                    <input type="hidden" name="code" value={code} />
                    <SubmitButton pending="Asking…">Ask to join</SubmitButton>
                  </ActionForm>
                </>
              ) : (
                <>
                  <p className={`${ui.hint} mt-2`}>Log in with your mobile number, then ask the captain to let you in.</p>
                  <Link href={`/login?next=${encodeURIComponent(here)}`} className={`${ui.button} mt-5`}>Log in to join</Link>
                </>
              )}
              {signedIn && info.state !== "open" && (
                <Link href="/dashboard" className={`${ui.buttonGhost} mt-5`}>Go to Home</Link>
              )}
            </>
          )}
        </div>
        <PageNote>CricSplit splits a cricket team&apos;s match costs and keeps track of who has paid.</PageNote>
    </PhotoPage>
  );
}

/** The Indian date of a moment, as yyyy-mm-dd. */
const istDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
