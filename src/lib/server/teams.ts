import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { notifyAdminRequests, notifyInvite } from "@/lib/notify";
import { TEAM_REQUEST_LIMITS, playersLimitText } from "@shared/team-requests";
import { checkText } from "@shared/text-rules";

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

/**
 * Asking to start a team (W30). Shared by the website's askToStartTeam action and the app's POST /api/v1/teams/request:
 * it runs on the server because the admin gets an email and a WhatsApp about it, sent after the response.
 */
export async function requestTeam(
  supabase: SupabaseClient, input: { name: string; city: string; players: string; heard: string },
): Promise<ActionResult> {
  const name = input.name.trim();
  const city = input.city.trim();
  const players = input.players.trim();
  const bad = checkText("teamName", name) ?? checkText("text", city, TEAM_REQUEST_LIMITS.city);
  if (bad) return { error: bad };
  if (!city) return { error: "Enter your city." };
  const n = /^[0-9]{1,3}$/.test(players) ? Number(players) : 0;
  if (n < TEAM_REQUEST_LIMITS.minPlayers) return { error: "Enter roughly how many players you have (at least 2)." };
  if (!input.heard) return { error: "Choose how you heard about CricSplit." };
  const { data: max } = await supabase.rpc("default_team_max");
  if (typeof max === "number" && n > max) return { error: `${playersLimitText(max)}.` };
  const { error } = await supabase.rpc("ask_to_start_team", { p_team_name: name, p_city: city, p_players: n, p_heard: input.heard });
  if (error) return { error: friendly(error) };
  after(() => notifyAdminRequests(supabase));
  return { ok: true };
}
