"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BackIcon } from "./icons";

// Screens visited in this tab since the app loaded (moves inside the app only).
let visited = 0;
/**
 * The screens behind this one in this tab, as far as CricSplit knows (11 Dec 2026): a move made
 * with the browser's or phone's Back pops one, any other move adds one. Back links use it to go
 * back for real when the screen they point to is the one just behind, so that screen comes back
 * where you left it instead of opening fresh at the top.
 */
const trail: string[] = [];
let historyMove = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { historyMove = true; });

/** Counts moves between screens, so Back knows whether there's a CricSplit screen to go back to. */
export function NavTracker() {
  const path = usePathname();
  useEffect(() => {
    visited += 1;
    if (historyMove && trail.length > 1 && trail[trail.length - 2] === path) trail.pop();
    else if (trail[trail.length - 1] !== path) trail.push(path);
    historyMove = false;
  }, [path]);
  return null;
}

/** The screen just behind this one in this tab, if CricSplit knows it. */
export function previousPath(): string | null {
  return trail.length > 1 ? trail[trail.length - 2] : null;
}

/** Is `href` the screen just behind this one? (Only the path counts, not ?query or #part.) */
export function isPreviousScreen(href: string): boolean {
  const prev = previousPath();
  if (!prev || typeof window === "undefined") return false;
  return new URL(href, window.location.origin).pathname === prev;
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
      className="sky-btn">
      <BackIcon size={22} />
    </button>
  );
}

/**
 * A back link to a fixed screen (Profile, the team…). When that screen is the one just behind,
 * it goes back in history instead, so the screen keeps its place (owner, 11 Dec 2026: Profile →
 * Help → back used to land at the top of Profile). Still a real link: open in a new tab works.
 */
export function BackLink({ href, className, label = "Back", children }: {
  href: string; className?: string; label?: string; children?: ReactNode;
}) {
  const router = useRouter();
  return (
    <Link href={href} aria-label={label} className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        if (isPreviousScreen(href)) {
          e.preventDefault();
          router.back();
        }
      }}>
      {children ?? <BackIcon size={22} />}
    </Link>
  );
}
