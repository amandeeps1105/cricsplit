"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BackIcon } from "./icons";

// Screens visited in this tab since the app loaded (moves inside the app only).
let visited = 0;

/** Counts moves between screens, so Back knows whether there's a CricSplit screen to go back to. */
export function NavTracker() {
  const path = usePathname();
  useEffect(() => { visited += 1; }, [path]);
  return null;
}

/**
 * Back to wherever the person came from inside CricSplit (login, Profile,
 * Help…). Opened straight from a link or a new tab, it goes to `fallback`.
 */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back"
      onClick={() => (visited > 1 ? router.back() : router.push(fallback))}
      className="grid h-11 w-11 place-items-center rounded-full text-ink transition hover:bg-wash active:scale-95">
      <BackIcon size={22} />
    </button>
  );
}
