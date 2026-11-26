"use client";

import { useEffect } from "react";
import { ANNOUNCEMENT_SEEN } from "@/components/HeaderBell";
import { markAnnouncementsSeen } from "@/lib/actions/notifications";

/**
 * Opening Notifications counts as having seen the newest announcement: it clears the bell's dot
 * (this browser) and, in the database, moves unseen announcements off the top next time (every device).
 */
export function SeenAnnouncements({ newest }: { newest: string | null }) {
  useEffect(() => {
    if (!newest) return;
    try { localStorage.setItem(ANNOUNCEMENT_SEEN, newest); } catch { /* private window */ }
    void markAnnouncementsSeen(newest).catch(() => { /* tried again next visit */ });
  }, [newest]);
  return null;
}
