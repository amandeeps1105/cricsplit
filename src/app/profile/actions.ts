"use server";

import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { saveProfile as saveProfileFor } from "@/lib/server/profile";

/** The checks and messages live in src/lib/server/profile.ts (shared with the app's /api/v1/profile). */
export async function saveProfile(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  return saveProfileFor(supabase, {
    fullName: String(form.get("full_name") ?? ""),
    upiId: String(form.get("upi_id") ?? ""),
    playerTypes: form.getAll("player_types").map(String),
  });
}

/** Called after the browser uploads the photo to Storage (or with null to remove it). */
export async function setMyAvatar(url: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_avatar", { p_avatar_url: url });
  if (error) return { error: friendly(error) };
  return { ok: true };
}
