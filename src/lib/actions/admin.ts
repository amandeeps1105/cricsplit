"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { ANNOUNCEMENT_TAG } from "@/lib/announcement";
import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "./result";
import { storagePath } from "@/lib/storage-path";
import { runDueReminders } from "@/lib/server/admin";
import { serverLog } from "@/lib/server/log";
import { notifyAccountChanges } from "@/lib/notify";
import { toE164 } from "@/lib/phone";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Every admin action is checked again in the database (is_admin); this just calls it. */
async function run(fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: friendly(error) };
  return { ok: true };
}

export async function adminRenameTeam(_: ActionResult, form: FormData) {
  return run("admin_rename_team", { p_team: str(form, "team"), p_name: str(form, "name") });
}

export async function adminSetCaptain(_: ActionResult, form: FormData) {
  const player = str(form, "player");
  if (!player) return { error: "Pick the new captain." };
  return run("admin_set_captain", { p_team: str(form, "team"), p_player: player });
}

/** The most current players one team may have (empty: back to the usual limit). */
export async function adminSetTeamMaxPlayers(_: ActionResult, form: FormData): Promise<ActionResult> {
  const raw = str(form, "max");
  if (raw && !/^[0-9]{1,3}$/.test(raw)) return { error: "Enter a number from 2 to 500, or leave it empty for the usual limit." };
  const res = await run("admin_set_team_max_players", { p_team: str(form, "team"), p_max: raw ? Number(raw) : null });
  if (res.ok) revalidatePath("/admin/teams");
  return res;
}

/** The usual limit for every team without one of its own; the request form follows it too. */
export async function adminSetDefaultTeamMax(_: ActionResult, form: FormData): Promise<ActionResult> {
  const raw = str(form, "max");
  if (!/^[0-9]{1,3}$/.test(raw)) return { error: "Enter a number from 2 to 500." };
  const res = await run("admin_set_default_team_max", { p_max: Number(raw) });
  if (res.ok) revalidatePath("/admin/teams");
  return res;
}

const STANDING = {
  warn: { fn: "admin_warn", arg: "p_reason" },
  hold: { fn: "admin_hold", arg: "p_reason" },
  ban: { fn: "admin_ban", arg: "p_reason" },
  lift: { fn: "admin_lift", arg: "p_note" },
} as const;

/**
 * Warn, hold for 14 days, ban, or lift (security round 3a). The database checks it's
 * the admin and does the rest; the player's email goes straight away (with the
 * server key; the daily run catches anything that didn't).
 */
export async function adminSetStanding(_: ActionResult, form: FormData): Promise<ActionResult> {
  const what = str(form, "what") as keyof typeof STANDING;
  const step = STANDING[what];
  if (!step) return { error: "Pick warn, hold, ban or lift." };
  const reason = str(form, "reason");
  if (reason.length < 5) return { error: what === "lift" ? "Add a short note (at least 5 characters)." : "Give a reason (at least 5 characters)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc(step.fn, { p_player: str(form, "player"), [step.arg]: reason });
  if (error) return { error: friendly(error) };
  await notifyAccountChanges(supabase, process.env.CRON_SECRET || undefined);
  revalidatePath("/admin/players");
  return { ok: true };
}

/**
 * Approve, Not yet or Decline a request to start a team (W30). The player's bell is written with the answer;
 * WhatsApp and email go straight away (the daily run catches anything that didn't). A failed message never undoes it.
 */
export async function adminAnswerTeamRequest(_: ActionResult, form: FormData): Promise<ActionResult> {
  const answer = str(form, "answer");
  if (answer === "decline" && !str(form, "reason")) return { error: "Choose a reason." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_answer_team_request", {
    p_request: str(form, "request"), p_answer: answer, p_reason: str(form, "reason") || null, p_note: str(form, "note") || null,
  });
  if (error) return { error: friendly(error) };
  if (data === false) return { gone: "That request was already answered." };
  await notifyAccountChanges(supabase, process.env.CRON_SECRET || undefined);
  revalidatePath("/admin/team-requests");
  return { ok: true };
}

/** Lets in a player stuck on the email code (number unused for 6 months) after checking it's him by other means. */
export async function adminClearEmailCheck(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run("admin_clear_email_check", { p_player: str(form, "player") });
}

export async function adminFixPlayer(_: ActionResult, form: FormData) {
  return run("admin_fix_player", { p_player: str(form, "player"), p_full_name: str(form, "name"), p_phone: str(form, "phone") });
}

export async function adminMergePlayers(_: ActionResult, form: FormData): Promise<ActionResult> {
  const keep = str(form, "keep");
  const result = await run("admin_merge_players", { p_keep: keep, p_remove: str(form, "remove") });
  if (result.error) return result;
  redirect(`/admin/players?q=${encodeURIComponent(keep)}&merged=1`);
}

export async function adminRefreshGrades(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_refresh_grades");
  if (error) return { error: friendly(error) };
  return { ok: true };
}

/** Delete a player's account for them (a request received by email). Photo first, then the database. */
export async function adminDeletePlayer(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) return { error: "Admins only." };
  const photo = storagePath(str(form, "avatar") || null, "avatars");
  const { data, error } = await supabase.rpc("admin_request_deletion", { p_player: str(form, "player") });
  if (error) return { error: friendly(error) };
  if (photo) {
    await supabase.storage.from("avatars").remove([photo]);
  }
  return data === "deleted"
    ? { ok: true }
    : { error: "Requested. It finishes by itself once they've paid what they owe or the captain writes it off." };
}

const NOT_FREED: Record<string, string> = {
  not_held: "This number isn't on hold, so there's nothing to free. It can sign up now.",
  banned: "This number is banned. Lift the ban first, under Warned, Held, Banned or Flagged.",
  changed: "Someone just changed their login away from this number. It stays on hold for 7 days so the change can be undone.",
};

/** A deleted account's number is held for 30 days; this lets it sign up again sooner (owner, 1 Jan 2027: for testing). */
export async function adminFreeNumber(_: ActionResult, form: FormData): Promise<ActionResult> {
  const phone = toE164(str(form, "phone"));
  if (!phone) return { error: "Enter the 10-digit mobile number." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_free_number", { p_phone: phone });
  if (error) return { error: friendly(error) };
  return data === "freed" ? { ok: true } : { error: NOT_FREED[String(data)] ?? "That didn't work. Please try again." };
}

/** Admin tool: a deliberate server error and log line, to check both reach Sentry (Issues and Logs). */
export async function adminTestError(): Promise<void> {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) return;
  serverLog("test log line from the server (sent by the admin, safe to ignore)", { area: "health", result: "test" });
  throw new Error("CricSplit test error from the server (sent by the admin, safe to ignore)");
}

/** Admin switch: let everyone (not just the admin) start teams or add matches, or let new numbers sign up. */
export async function adminSetSwitch(_: ActionResult, form: FormData): Promise<ActionResult> {
  const key = str(form, "key");
  if (key !== "teams_open" && key !== "matches_open" && key !== "signups_open" && key !== "last_seen_captains" && key !== "advance_open" && key !== "reverse_open" && key !== "availability_open"
    && key !== "one_team_only" && key !== "give_up_open") return { error: "Unknown switch." };
  return run("admin_set_switch", { p_key: key, p_on: str(form, "on") === "1" });
}

/** Admin: send every reminder that's due now (the daily run does this at 11 am on Live). */
export async function adminRunReminders(): Promise<ActionResult> {
  return runDueReminders(await createClient());
}

/** Per player: whether they may start new teams. */
export async function adminSetCanCreateTeams(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run("admin_set_can_create_teams", { p_player: str(form, "player"), p_on: str(form, "on") === "1" });
}

/** Admin: post an announcement (replaces the one showing). The end date is the end of that day in India. */
export async function adminPostAnnouncement(_: ActionResult, form: FormData): Promise<ActionResult> {
  const title = str(form, "title");
  const body = str(form, "body");
  const place = str(form, "place");
  const until = str(form, "until");
  if (title.length < 3) return { error: "Add a short title." };
  if (body.length < 3) return { error: "Add the message." };
  if (!["both", "landing", "home"].includes(place)) return { error: "Choose where it shows." };
  if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return { error: "Pick a valid end date." };
  const result = await run("admin_post_announcement", {
    p_title: title, p_body: body, p_place: place, p_ends_at: until ? `${until}T23:59:59+05:30` : null,
  });
  // The tag clears the cached announcement itself; the path alone rebuilt the page with the old answer.
  if (result.ok) { revalidateTag(ANNOUNCEMENT_TAG); revalidatePath("/"); }
  return result;
}

export async function adminEndAnnouncement(_: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await run("admin_end_announcement", { p_id: str(form, "id") });
  // The tag clears the cached announcement itself; the path alone rebuilt the page with the old answer.
  if (result.ok) { revalidateTag(ANNOUNCEMENT_TAG); revalidatePath("/"); }
  return result;
}

/** Undo a login number or email change within 7 days, after checking with the player (G4). */
export async function adminUndoContactChange(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (form.get("checked") !== "yes") return { error: "Tick the box once you've checked with the player." };
  const id = Number(str(form, "id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Pick a change to undo." };
  const result = await run("admin_undo_contact_change", { p_id: id });
  if (result.ok) revalidatePath("/admin/logins");
  return result;
}

/** Mobile app versions (M1a.4): the oldest app allowed, the newest, and what the "Please update" screen says. */
export async function adminSetAppVersion(_: ActionResult, form: FormData): Promise<ActionResult> {
  const platform = str(form, "platform");
  if (platform !== "android" && platform !== "ios") return { error: "Choose Android or iPhone." };
  const min = str(form, "min");
  const latest = str(form, "latest");
  const pattern = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
  if (!pattern.test(min) || !pattern.test(latest)) return { error: "Write versions like 1.2.0." };
  const url = str(form, "url");
  if (url && !/^https:\/\/\S+$/.test(url)) return { error: "The update link must start with https://." };
  return run("admin_set_app_version", {
    p_platform: platform, p_min: min, p_latest: latest, p_message: str(form, "message") || null, p_url: url || null,
  });
}
