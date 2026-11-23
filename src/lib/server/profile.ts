import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UPI_PATTERN } from "@/lib/profile";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { notifyAccountChanges } from "@/lib/notify";

/**
 * Saving your profile (name, UPI ID, player types). Shared by the website's
 * server action and the app's POST /api/v1/profile, so the checks and the
 * messages are the same. It runs on the server because a changed or removed
 * UPI ID sends a WhatsApp and email notice (the database queues it).
 */

export const PLAYER_TYPES = ["batsman", "bowler", "all_rounder", "wicket_keeper"] as const;

export interface ProfileInput {
  fullName: string;
  upiId: string;
  playerTypes: string[];
}

export async function saveProfile(supabase: SupabaseClient, input: ProfileInput): Promise<ActionResult> {
  const name = input.fullName.trim();
  const upi = input.upiId.trim();
  const types = input.playerTypes;
  if (!name || name.length > 80) return { error: "Enter your name (up to 80 characters)." };
  if (upi && !UPI_PATTERN.test(upi)) return { error: "That UPI ID doesn't look right. It should look like name@okaxis." };
  if (types.some((t) => !(PLAYER_TYPES as readonly string[]).includes(t))) return { error: "Pick from the player types shown." };
  const { error } = await supabase.rpc("update_my_profile", {
    p_full_name: name, p_upi_id: upi, p_player_types: types,
  });
  if (error) return { error: friendly(error) };
  // A changed or removed UPI ID: the database queued a notice; send it now.
  await notifyAccountChanges(supabase);
  return { ok: true };
}
