"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A thin gold bar at the top of the screen the moment a link is tapped, until
 * the next screen arrives. (Replaces per-screen loading.tsx skeletons, which
 * in Next 15 could leave a button stuck on "Saving…" after a save.)
 */
export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams();
  const [on, setOn] = useState(false);

  // New screen arrived.
  useEffect(() => setOn(false), [path, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Capture phase: Next's <Link> calls preventDefault before a bubbling listener would see it.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setOn(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Never leave it running if a screen fails to load.
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 15000);
    return () => clearTimeout(t);
  }, [on]);

  if (!on) return null;
  return (
    <div role="progressbar" aria-label="Loading" className="nav-progress pointer-events-none fixed inset-x-0 top-0 z-[95] h-[3px]">
      <span className="block h-full bg-bail" />
    </div>
  );
}
