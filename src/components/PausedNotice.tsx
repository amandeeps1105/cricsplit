import Link from "next/link";
import { ui } from "./ui";

/** Shown instead of the "new team" / "new match" form while the admin has creation switched off (or off for this player, or he already runs a team). */
export function PausedNotice({ what, back, blocked, runsTeam }: { what: "team" | "match"; back: string; blocked?: boolean; runsTeam?: boolean }) {
  if (blocked) {
    return (
      <div className={`${ui.card} px-6 py-[2.125rem] text-center`} role="status">
        <p className="text-lg font-[550]">You can&apos;t start new teams</p>
        <p className={`${ui.hint} mt-1.5 !text-[15px]`}>The admin has turned this off for your account. Your teams and matches work as before.</p>
        <Link href={back} className={`${ui.buttonGhost} mt-5`}>Back</Link>
      </div>
    );
  }
  if (runsTeam) {
    return (
      <div className={`${ui.card} px-6 py-[2.125rem] text-center`} role="status">
        <p className="text-lg font-[550]">You already run a team</p>
        <p className={`${ui.hint} mt-1.5 !text-[15px]`}>For now, one person can be captain or treasurer of only one open team. You can still play in as many teams as you like.</p>
        <Link href={back} className={`${ui.buttonGhost} mt-5`}>Back</Link>
      </div>
    );
  }
  return (
    <div className={`${ui.card} px-6 py-[2.125rem] text-center`} role="status">
      <p className="text-lg font-[550]">
        {what === "team" ? "New teams are paused for now" : "New matches are paused for now"}
      </p>
      <p className={`${ui.hint} mt-1.5 !text-[15px]`}>
        CricSplit is being tested with one team before it opens to everyone. {what === "team" ? "Starting a team" : "Adding matches"} opens soon.
      </p>
      <Link href={back} className={`${ui.buttonGhost} mt-5`}>Back</Link>
    </div>
  );
}
