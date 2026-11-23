import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { notifyInvite } from "@/lib/notify";

/**
 * Adding a player to a team. Shared by the website's addPlayer action and the
 * app's POST /api/v1/teams/players, so the checks and messages are identical. It
 * runs on the server because a player who isn't registered yet gets the WhatsApp
 * invite (once per player and team), sent after the response.
 */
export async function addPlayer(
  supabase: SupabaseClient, input: { teamId: string; name: string; phone: string },
): Promise<ActionResult & { playerId?: string }> {
  const name = input.name.trim();
  const phone = input.phone.trim();
  if (!name) return { error: "Enter the player's name." };
  if (!phone) return { error: "Enter the player's mobile number." };
  const { data: player, error } = await supabase.rpc("add_player", { p_team: input.teamId, p_full_name: name, p_phone: phone });
  if (error) return { error: friendly(error) };
  // Invite them on WhatsApp if they aren't registered yet (once per team).
  if (player) after(() => notifyInvite(supabase, input.teamId, String(player)));
  return { ok: true, playerId: player ? String(player) : undefined };
}
