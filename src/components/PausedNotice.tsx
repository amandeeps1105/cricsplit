import Link from "next/link";
import { ui } from "./ui";

/** Shown instead of the "new team" / "new match" form while the admin has creation switched off. */
export function PausedNotice({ what, back }: { what: "team" | "match"; back: string }) {
  return (
    <div className={`${ui.card} p-5 text-center`} role="status">
      <p className="font-display text-lg font-extrabold">
        {what === "team" ? "New teams are paused for now" : "New matches are paused for now"}
      </p>
      <p className={`${ui.hint} mt-1.5`}>
        CricSplit is being tested with one team before it opens to everyone. {what === "team" ? "Starting a team" : "Adding matches"} opens soon.
      </p>
      <Link href={back} className={`${ui.buttonGhost} mt-4`}>Back</Link>
    </div>
  );
}
