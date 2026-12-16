import "server-only";
import { WAIT_MS } from "@/lib/wait-limits";
import { supabaseEnv } from "@/lib/supabase/env";
import type { AnnouncementData } from "@/components/Announcement";

/**
 * The announcement for logged-out visitors, read without any login cookie so
 * the landing page can stay cached. Refreshed straight away when the admin posts
 * or takes one down; otherwise once an hour (so one whose end date passes drops off
 * within the hour). Was every minute, which rebuilt the page on the server up to
 * ~1,400 times a day for bots (Vercel CPU, 16 Dec 2026).
 */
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
        next: { revalidate: 3600 },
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
