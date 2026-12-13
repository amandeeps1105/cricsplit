"use client";

import { useEffect } from "react";
import { markAnnouncementsSeen } from "@/lib/actions/notifications";
import { BELL_REFRESH } from "@/components/HeaderBell";

/**
 * Opening Notifications counts as having seen the newest announcement: in the database (every device), so the bell
 * stops counting it and it moves off the top next time.
 */
export function SeenAnnouncements({ newest }: { newest: string | null }) {
  useEffect(() => {
    if (!newest) return;
    try { localStorage.removeItem("cs-bell-seen"); } catch { /* old note, no longer used (13 Dec 2026) */ }
    // Once saved, the bell (on the next screen) asks again, so it never shows the +1 for a moment.
    void markAnnouncementsSeen(newest).then(() => window.dispatchEvent(new Event(BELL_REFRESH)))
      .catch(() => { /* tried again next visit */ });
  }, [newest]);
  return null;
}
