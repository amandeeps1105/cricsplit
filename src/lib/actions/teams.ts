"use server";

import { checkText } from "@shared/text-rules";
import { TEAM_REQUEST_LIMITS, playersLimitText } from "@shared/team-requests";
import { addPlayer as addPlayerFor } from "@/lib/server/teams";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "./result";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function createTeam(_: ActionResult, form: FormData): Promise<ActionResult> {
  const name = str(form, "name");
  if (!name) return { error: "Give your team a name." };
  if (name.length > 60) return { error: "Keep the name under 60 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_team", { p_name: name });
  if (error) return { error: friendly(error) };
  redirect(`/teams/${data}/players?new=1`);
}

/** New teams start by request for now (W30): ask the admin. The database checks everything again. */
export async function askToStartTeam(_: ActionResult, form: FormData): Promise<ActionResult> {
  const name = str(form, "name");
  const city = str(form, "city");
  const players = str(form, "players");
  const bad = checkText("teamName", name) ?? checkText("text", city, TEAM_REQUEST_LIMITS.city);
  if (bad) return { error: bad };
  if (!city) return { error: "Enter your city." };
  const n = /^[0-9]{1,3}$/.test(players) ? Number(players) : 0;
  if (n < TEAM_REQUEST_LIMITS.minPlayers) return { error: "Enter roughly how many players you have (at least 2)." };
  if (!str(form, "heard")) return { error: "Choose how you heard about CricSplit." };
  const supabase = await createClient();
  const { data: max } = await supabase.rpc("default_team_max");
  if (typeof max === "number" && n > max) return { error: `${playersLimitText(max)}.` };
  const { error } = await supabase.rpc("ask_to_start_team", { p_team_name: name, p_city: city, p_players: n, p_heard: str(form, "heard") });
  return error ? { error: friendly(error) } : { ok: true };
}

export async function renameTeam(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const name = str(form, "name");
  if (!name) return { error: "Give your team a name." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_team", { p_team: team, p_name: name });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

export async function addPlayer(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  // The checks, messages and WhatsApp invite live in src/lib/server/teams.ts (shared with the app's API).
  const { error } = await addPlayerFor(supabase, { teamId: str(form, "team"), name: str(form, "name"), phone: str(form, "phone") });
  return error ? { error } : { ok: true };
}

/** Captain or treasurer: automatic WhatsApp reminders on or off for the team. */
export async function setAutoReminders(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_auto_reminders", { p_team: str(form, "team"), p_on: str(form, "on") === "1" });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

async function teamAction(form: FormData, fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  const team = str(form, "team");
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_team: team, ...args });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

export async function setTreasurer(_: ActionResult, form: FormData) {
  const player = str(form, "player");
  return teamAction(form, "set_treasurer", { p_player: player || null });
}

export async function removePlayer(_: ActionResult, form: FormData) {
  return teamAction(form, "remove_player", { p_player: str(form, "player") });
}

export async function transferCaptaincy(_: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await teamAction(form, "transfer_captaincy", { p_player: str(form, "player") });
  if (result.error) return result;
  redirect(`/teams/${str(form, "team")}`);
}

/** Called after the browser uploads the logo to Storage (or with null to remove it). */
export async function setTeamLogo(team: string, url: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_team_logo", { p_team: team, p_logo_url: url });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

export async function closeTeam(_: ActionResult, form: FormData) {
  return teamAction(form, "close_team", {});
}

export async function reopenTeam(_: ActionResult, form: FormData) {
  return teamAction(form, "reopen_team", {});
}

/** Captain: delete a team that has no finalized matches or payments. Admin: any team. */
export async function deleteTeam(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_team", { p_team: str(form, "team") });
  if (error) return { error: friendly(error) };
  redirect(str(form, "after") === "admin" ? "/admin/teams?deleted=1" : "/teams?deleted=1");
}

/** Captain cancels what a player owes (e.g. he asked to delete his account and won't pay). */
export async function writeOffDues(_: ActionResult, form: FormData): Promise<ActionResult> {
  const reason = str(form, "reason");
  const kind = str(form, "kind");
  if (kind !== "forgive" && kind !== "give_up") return { error: "Choose Forgive or Give up." };
  if (!reason) return { error: kind === "forgive" ? "Give a reason, e.g. “Birthday” or “Hard month”." : "Give a reason, e.g. “Left the company”." };
  const cover = str(form, "cover");
  if (cover !== "team" && !cover.startsWith("player:")) return { error: "Choose who covers it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("write_off_dues", {
    p_team: str(form, "team"), p_player: str(form, "player"), p_reason: reason, p_kind: kind,
    p_cover: cover === "team" ? "team" : "player", p_bearer: cover === "team" ? null : cover.slice("player:".length),
  });
  if (error) return { error: friendly(error) };
  return { ok: true };
}
