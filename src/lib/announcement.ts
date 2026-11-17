import "server-only";
import { supabaseEnv } from "@/lib/supabase/env";
import type { AnnouncementData } from "@/components/Announcement";

/**
 * The announcement for logged-out visitors, read without any login cookie so
 * the landing page can stay cached. Refreshed every minute, and straight away
 * when the admin posts or takes one down.
 */
export async function landingAnnouncement(): Promise<AnnouncementData | null> {
  try {
    const { url, key } = supabaseEnv();
    const res = await fetch(`${url}/rest/v1/rpc/current_announcement`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_place: "landing" }),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as AnnouncementData[];
    return rows[0] ? { id: rows[0].id, title: rows[0].title, body: rows[0].body } : null;
  } catch {
    return null;
  }
}
