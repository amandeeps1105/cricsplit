import type { Metadata } from "next";
import Link from "next/link";
import { joinInfo } from "@/app/join/[code]/info";
import { TeamBadge } from "@/components/kit";
import { Split } from "@/components/site/SiteShell";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Join a team",
  robots: { index: false, follow: false },
  // The address is the key to asking: other sites never see it.
  referrer: "no-referrer",
};

/** A team's join link, before logging in: its name and logo, nothing else. After logging in he gets the app's own page. */
export default async function SiteJoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const info = await joinInfo(code);
  mustAnswer();
  return (
    <Split kind="join">
      {info.found ? (
        <>
          <h1>Join Your Team</h1>
          <div className="team"><TeamBadge name={info.team_name} logoUrl={info.logo_url} size={84} /><b data-testid="join-team">{info.team_name}</b></div>
          <p className="lead">Log in with your mobile number, then ask the captain to let you in.</p>
          <Link className="cta big" href={`/login?next=${encodeURIComponent(`/join/${code}`)}`}>Log In to Join</Link>
        </>
      ) : (
        <>
          <h1>This Link Doesn&apos;t Work</h1>
          <p className="lead expired"><b>It has expired or was switched off.</b></p>
          <p className="lead">Join links work for 7 days. Ask your captain to share a new one, or to add your mobile number.</p>
          <Link className="cta big ghost" href="/">Go to CricSplit</Link>
        </>
      )}
      <p className="under">CricSplit splits a cricket team&apos;s match costs and keeps track of who has paid.</p>
    </Split>
  );
}
