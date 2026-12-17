import "server-only";
import { WAIT_MS } from "@/lib/wait-limits";
import { supabaseEnv } from "@/lib/supabase/env";
import type { AnnouncementData } from "@/components/Announcement";

/**
 * The announcement for logged-out visitors, read without any login cookie so
 * the landing page can stay cached. Posting or ending one on the website refreshes it
 * straight away (the ANNOUNCEMENT_TAG below). Otherwise it's re-read every hour: that
 * covers one posted or ended from the phone app (which talks to the database directly),
 * an end date passing, and a slow answer that left it out. Was every minute (up to
 * ~1,400 server rebuilds a day, mostly for bots), then 10 minutes (~130 a day); an hour
 * since 17 Dec 2026, owner's choice (Vercel CPU).
 */
/** Cache tag of the landing page's announcement: revalidateTag(ANNOUNCEMENT_TAG) refreshes it. */
export const ANNOUNCEMENT_TAG = "announcement";

export async function landingAnnouncement(): Promise<AnnouncementData | null> {
  try {
    const { url, key } = supabaseEnv();
    // At most WAIT_MS.announcement, then the page shows without it. A timer rather than a fetch
    // signal, so Next.js keeps caching the answer exactly as before.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const res = await Promise.race([
      fetch(`${url}/rest/v1/rpc/current_announcement`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_place: "landing" }),
        next: { revalidate: 3600, tags: [ANNOUNCEMENT_TAG] },
      }),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), WAIT_MS.announcement); }),
    ]).finally(() => clearTimeout(timer));
    if (!res?.ok) return null;
    const rows = (await res.json()) as AnnouncementData[];
    return rows[0] ? { id: rows[0].id, title: rows[0].title, body: rows[0].body } : null;
  } catch {
    return null;
  }
}
