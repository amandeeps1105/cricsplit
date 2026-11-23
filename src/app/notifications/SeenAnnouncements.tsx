"use client";

import { useEffect } from "react";
import { ANNOUNCEMENT_SEEN } from "@/components/HeaderBell";

/** Opening Notifications counts as having seen the newest announcement (clears the bell's dot). */
export function SeenAnnouncements({ newest }: { newest: string | null }) {
  useEffect(() => {
    if (!newest) return;
    try { localStorage.setItem(ANNOUNCEMENT_SEEN, newest); } catch { /* private window */ }
  }, [newest]);
  return null;
}
