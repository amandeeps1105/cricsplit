"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UPI_PATTERN } from "@/lib/profile";
import { friendly, type ActionResult } from "@/lib/actions/result";

const TYPES = ["batsman", "bowler", "all_rounder", "wicket_keeper"];

export async function saveProfile(_: ActionResult, form: FormData): Promise<ActionResult> {
  const name = String(form.get("full_name") ?? "").trim();
  const upi = String(form.get("upi_id") ?? "").trim();
  const types = form.getAll("player_types").map(String);
  if (!name || name.length > 80) return { error: "Enter your name (up to 80 characters)." };
  if (upi && !UPI_PATTERN.test(upi)) return { error: "That UPI ID doesn't look right. It should look like name@okaxis." };
  if (types.some((t) => !TYPES.includes(t))) return { error: "Pick from the player types shown." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", {
    p_full_name: name, p_upi_id: upi, p_player_types: types,
  });
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Called after the browser uploads the photo to Storage (or with null to remove it). */
export async function setMyAvatar(url: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_avatar", { p_avatar_url: url });
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
