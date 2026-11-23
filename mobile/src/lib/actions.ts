import { File } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import { friendly } from "@shared/errors";
import { api } from "./api";
import { supabase } from "./supabase";

/**
 * The app's changes. Most call the same database function as the website's
 * server action ("direct" in docs/MOBILE-API.md); the database checks every rule.
 * Those that send a WhatsApp or email go through our server (/api/v1).
 * Each returns { error } with the website's words, or { ok: true }.
 */
export type Result = { ok: true; error?: undefined } | { ok?: undefined; error: string };

async function rpc(fn: string, args: Record<string, unknown> = {}): Promise<Result> {
  const { error } = await supabase.rpc(fn, args);
  return error ? { error: friendly(error) } : { ok: true };
}

// Teams (src/lib/actions/teams.ts)

export async function createTeam(name: string): Promise<{ error: string } | { teamId: string }> {
  const n = name.trim();
  if (!n) return { error: "Give your team a name." };
  if (n.length > 60) return { error: "Keep the name under 60 characters." };
  const { data, error } = await supabase.rpc("create_team", { p_name: n });
  return error ? { error: friendly(error) } : { teamId: String(data) };
}

export function renameTeam(teamId: string, name: string) {
  if (!name.trim()) return Promise.resolve<Result>({ error: "Give your team a name." });
  return rpc("rename_team", { p_team: teamId, p_name: name.trim() });
}

/** Through our server: a player who isn't registered yet gets the WhatsApp invite. */
export async function addPlayer(teamId: string, name: string, phone: string): Promise<Result> {
  const r = await api<{ ok: true; playerId: string | null }>("/api/v1/teams/players", { body: { teamId, name, phone } });
  return r.error !== undefined ? { error: r.error } : { ok: true };
}

export const setAutoReminders = (teamId: string, on: boolean) => rpc("set_auto_reminders", { p_team: teamId, p_on: on });
export const setTreasurer = (teamId: string, playerId: string | null) => rpc("set_treasurer", { p_team: teamId, p_player: playerId });
export const removePlayer = (teamId: string, playerId: string) => rpc("remove_player", { p_team: teamId, p_player: playerId });
export const transferCaptaincy = (teamId: string, playerId: string) => rpc("transfer_captaincy", { p_team: teamId, p_player: playerId });
export const closeTeam = (teamId: string) => rpc("close_team", { p_team: teamId });
export const reopenTeam = (teamId: string) => rpc("reopen_team", { p_team: teamId });
export const deleteTeam = (teamId: string) => rpc("delete_team", { p_team: teamId });

// Notifications

export const markAllRead = () => rpc("mark_notifications_read", { p_ids: null, p_all: true });

/** Marks the item read and says where it points (a website path), or null if it isn't yours. */
export async function openNotification(id: string): Promise<string | null> {
  const { data } = await supabase.rpc("open_notification", { p_id: id });
  return typeof data === "string" ? data : null;
}

// Profile (src/lib/server/profile.ts, through /api/v1/profile so UPI change notices go out)

export async function saveProfile(input: { fullName: string; upiId: string; playerTypes: string[] }): Promise<Result> {
  const r = await api("/api/v1/profile", { body: input });
  return r.error !== undefined ? { error: r.error } : { ok: true };
}

/** "Confirm it's you": a WhatsApp code to the player's own number (never creates an account). */
export async function sendConfirmCode(phoneDigits: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithOtp({ phone: "+" + phoneDigits, options: { shouldCreateUser: false } });
  if (!error) return { ok: true };
  return { error: error.status === 429 ? "Too many codes asked for. Please wait a few minutes and try again." : "We couldn't send the code. Please try again." };
}

export async function checkConfirmCode(phoneDigits: string, code: string): Promise<Result> {
  if (!/^[0-9]{6}$/.test(code)) return { error: "Enter the 6-digit code from WhatsApp." };
  const { error } = await supabase.auth.verifyOtp({ phone: "+" + phoneDigits, token: code, type: "sms" });
  return error ? { error: "That code didn't work. Check it, or ask for a new one." } : { ok: true };
}

/** "https://…/storage/v1/object/public/avatars/<id>/photo.jpg" -> "<id>/photo.jpg" */
export function storagePath(url: string | null, bucket: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}

/**
 * A new profile photo: the picked (already square-cropped) image is shrunk to
 * 400 px and uploaded into the player's own folder (database rule), then saved.
 * The old photo is removed afterwards.
 */
export async function uploadAvatar(playerId: string, pickedUri: string, oldUrl: string | null): Promise<Result> {
  try {
    const image = await ImageManipulator.ImageManipulator.manipulate(pickedUri).resize({ width: 400, height: 400 }).renderAsync();
    const saved = await image.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.82 });
    const bytes = await new File(saved.uri).arrayBuffer();
    const path = `${playerId}/photo-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, bytes, {
      contentType: "image/jpeg", cacheControl: "31536000", upsert: false,
    });
    if (upErr) throw upErr;
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const res = await rpc("set_my_avatar", { p_avatar_url: data.publicUrl });
    if (res.error) return res;
    const old = storagePath(oldUrl, "avatars");
    if (old) void supabase.storage.from("avatars").remove([old]);
    return { ok: true };
  } catch {
    return { error: "The photo couldn't be uploaded. Try another one." };
  }
}

export async function removeAvatar(oldUrl: string | null): Promise<Result> {
  const res = await rpc("set_my_avatar", { p_avatar_url: null });
  if (res.error) return res;
  const old = storagePath(oldUrl, "avatars");
  if (old) void supabase.storage.from("avatars").remove([old]);
  return { ok: true };
}
