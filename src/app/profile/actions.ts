"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UPI_PATTERN } from "@/lib/profile";
import { friendly, type ActionResult } from "@/lib/actions/result";

const TYPES = ["batsman", "bowler", "all_rounder", "wicket_keeper"];

export async function saveProfile(_: ActionResult, form: FormData): Promise<ActionResult> {
  const name = String(form.get("full_name") ?? "").trim();
  const upi = String(form.get("upi_id") ?? "").trim();
  const type = String(form.get("player_type") ?? "");
  if (!name || name.length > 80) return { error: "Enter your name (up to 80 characters)." };
  if (upi && !UPI_PATTERN.test(upi)) return { error: "That UPI ID doesn't look right. It should look like name@okaxis." };
  if (type && !TYPES.includes(type)) return { error: "Pick a player type." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", {
    p_full_name: name, p_upi_id: upi, p_avatar_url: null, p_player_type: type || null,
  });
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
