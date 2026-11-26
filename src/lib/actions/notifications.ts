"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** "Mark all read" on the Notifications screen. */
export async function markAllRead(): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("mark_notifications_read", { p_ids: null, p_all: true });
  revalidatePath("/notifications");
}

/** Opening Notifications: announcements up to the newest one shown count as seen (they leave the top). */
export async function markAnnouncementsSeen(upto: string): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("mark_announcements_seen", { p_upto: upto });
}
