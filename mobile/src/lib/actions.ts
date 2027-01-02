import type { Doubt } from "@shared/doubts";
import { playersLimitText, TEAM_REQUEST_LIMITS } from "@shared/team-requests";
import { codeRequest } from "@shared/login";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as ImageManipulator from "expo-image-manipulator";
import { friendly as wordsFor, isNetworkError, OFFLINE, UNSURE, UNSURE_SAFE } from "@shared/errors";
import { parseRupees } from "@shared/money/split";
import { PROOF_TEXT } from "@shared/proof";
import { withSaveKey } from "@shared/save-key";
import { checkText } from "@shared/text-rules";
import { cleanUtr, isValidUtr, PAY_OPTIONS } from "@shared/upi";
import { api } from "./api";
import { CONFIG } from "./config";
import { supabase } from "./supabase";

/** The database's message in plain words; no signal says so (nothing was saved), like the website's forms. */
const friendly = (error: { message?: string; code?: string } | null) => (isNetworkError(error) ? OFFLINE : wordsFor(error));

/**
 * The app's changes. Most call the same database function as the website's
 * server action ("direct" in docs/MOBILE-API.md); the database checks every rule.
 * Those that send a WhatsApp or email go through our server (/api/v1).
 * Each returns { error } with the website's words, or { ok: true }.
 */
export type Result = { ok: true; error?: undefined } | { ok?: undefined; error: string };

async function rpc(fn: string, args: Record<string, unknown> = {}, saveKey?: string): Promise<Result> {
  const { error } = await withSaveKey(supabase.rpc(fn, args), saveKey);
  return error ? { error: maybeSaved(friendly(error), saveKey) } : { ok: true };
}

/** With the form's own number, a dropped connection says it's safe to try again (it may have been saved). */
const maybeSaved = (error: string, saveKey?: string) => (saveKey && (error === OFFLINE || error === UNSURE) ? UNSURE_SAFE : error);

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
/** One bell item read (a tapped pop-up, 0.6.0). */
export const markRead = (id: string) => rpc("mark_notifications_read", { p_ids: [id], p_all: false });
/** Opening Notifications: announcements up to this one stop sitting on top, on every device (W2). */
export const markAnnouncementsSeenEverywhere = (upto: string) => rpc("mark_announcements_seen", { p_upto: upto });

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
/**
 * The WhatsApp code for "Confirm it's you", with the same bot check answer as login (4p, W3 item 5): with CAPTCHA on
 * in Supabase Auth a code asked for without it is refused, which broke admin, UPI ID, email and delete.
 */
export async function sendConfirmCode(phoneDigits: string, captchaToken?: string): Promise<Result> {
  const req = codeRequest("+" + phoneDigits, captchaToken);
  const { error } = await supabase.auth.signInWithOtp({ ...req, options: { ...req.options, shouldCreateUser: false } });
  if (!error) return { ok: true };
  return { error: error.status === 429 ? "Too many codes asked for. Please wait a few minutes and try again."
    : error.code === "captcha_failed" ? "The quick bot check didn't finish. Please try again."
    : "We couldn't send the code. Please try again." };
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
  } catch (e) {
    return { error: isNetworkError(e as Error) ? OFFLINE : "The photo couldn't be uploaded. Try another one." };
  }
}

/** A captain's team logo (TeamLogo.tsx on the website): square, 320 px, into the team's own folder. */
export async function uploadTeamLogo(teamId: string, pickedUri: string, oldUrl: string | null): Promise<Result> {
  try {
    const image = await ImageManipulator.ImageManipulator.manipulate(pickedUri).resize({ width: 320, height: 320 }).renderAsync();
    const saved = await image.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.85 });
    const bytes = await new File(saved.uri).arrayBuffer();
    const path = `${teamId}/logo-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage.from("team-logos").upload(path, bytes, {
      contentType: "image/jpeg", cacheControl: "31536000", upsert: false,
    });
    if (upErr) throw upErr;
    const { data } = supabase.storage.from("team-logos").getPublicUrl(path);
    const res = await rpc("set_team_logo", { p_team: teamId, p_logo_url: data.publicUrl });
    if (res.error) return res;
    const old = storagePath(oldUrl, "team-logos");
    if (old) void supabase.storage.from("team-logos").remove([old]);
    return { ok: true };
  } catch (e) {
    return { error: isNetworkError(e as Error) ? OFFLINE : "The logo couldn't be uploaded. Try another image." };
  }
}

export async function removeTeamLogo(teamId: string, oldUrl: string | null): Promise<Result> {
  const res = await rpc("set_team_logo", { p_team: teamId, p_logo_url: null });
  if (res.error) return res;
  const old = storagePath(oldUrl, "team-logos");
  if (old) void supabase.storage.from("team-logos").remove([old]);
  return { ok: true };
}

// Matches and costs (src/lib/actions/matches.ts): all direct, the database checks every rule.

export async function createMatch(input: { teamId: string; date: string; opponent: string; venue: string; players: string[];
  /** Made from "Who's playing" (W28): the same draft, and the question closes. */
  question?: string | null;
  /** "Repeat last match" (APP-ROUND 15): the costs still ticked, shared by Everyone, all paid by `paidBy`. */
  costs?: { category: string; description: string | null; amount: string }[]; paidBy?: string; }):
  Promise<{ error: string } | { matchId: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Pick the match date." };
  if (input.players.length === 0) return { error: "Tick at least one player who played." };
  // Opponent and ground are required (security round, group 1); the database refuses bad text too.
  const bad = checkText("opponent", input.opponent) ?? checkText("ground", input.venue);
  if (bad) return { error: bad };
  const costs: { category: string; description: string | null; amount_paise: number }[] = [];
  for (const k of input.costs ?? []) {
    const amount = parseRupees(k.amount);
    if (!amount || amount <= 0) return { error: "Enter an amount for each ticked cost, or untick it." };
    costs.push({ category: k.category, description: k.description, amount_paise: amount });
  }
  if (costs.length && !input.players.includes(input.paidBy ?? "")) return { error: "Choose who paid, from the players who played." };
  const { data, error } = input.question
    ? await supabase.rpc("create_match_from_question", {
        p_question: input.question, p_match_date: input.date, p_opponent: input.opponent.trim(), p_venue: input.venue.trim(), p_players: input.players })
    : costs.length
    ? await supabase.rpc("create_match_with_costs", {
        p_team: input.teamId, p_match_date: input.date, p_opponent: input.opponent.trim(), p_venue: input.venue.trim(), p_players: input.players,
        p_paid_by: input.paidBy, p_costs: costs })
    : await supabase.rpc("create_match", {
        p_team: input.teamId, p_match_date: input.date, p_opponent: input.opponent.trim(), p_venue: input.venue.trim(), p_players: input.players,
      });
  return error ? { error: friendly(error) } : { matchId: String(data) };
}

// Who's playing (W28, APP-ROUND 17). The database decides everything.

export interface AvailabilityInput { opponent: string; venue: string; date: string; time: string; needed: string; replyBy: string }

/** Captain: ask who's playing (`teamId`), or change what was asked (`question`). `replyBy` is an ISO moment. */
export async function saveAvailability(input: AvailabilityInput & { teamId?: string; question?: string }): Promise<{ error: string } | { id: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Pick the match date." };
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(input.time)) return { error: "Pick the start time." };
  if (!/^\d{1,2}$/.test(input.needed)) return { error: "Players needed must be between 2 and 30." };
  if (!input.replyBy) return { error: "Pick when players should reply by." };
  const bad = checkText("opponent", input.opponent) ?? checkText("ground", input.venue);
  if (bad) return { error: bad };
  const details = { p_opponent: input.opponent.trim(), p_venue: input.venue.trim(), p_match_date: input.date, p_start_time: input.time,
    p_needed: Number(input.needed), p_reply_by: input.replyBy };
  const { data, error } = input.question
    ? await supabase.rpc("change_availability", { p_question: input.question, ...details })
    : await supabase.rpc("ask_availability", { p_team: input.teamId, ...details });
  if (error) return { error: friendly(error) };
  return { id: input.question || String(data) };
}

export const cancelAvailability = (question: string) => rpc("cancel_availability", { p_question: question });

/** In, Out or Maybe: for himself, or (captain) for `player`. */
export const answerAvailability = (question: string, answer: "in" | "out" | "maybe", player?: string | null) =>
  rpc("answer_availability", { p_question: question, p_answer: answer, p_player: player ?? null });

export async function updateMatch(input: { matchId: string; date: string; opponent: string; venue: string; players: string[] }): Promise<Result> {
  if (input.players.length === 0) return { error: "At least one player has to have played." };
  const bad = checkText("opponent", input.opponent) ?? checkText("ground", input.venue);
  if (bad) return { error: bad };
  const r = await rpc("update_match", { p_match: input.matchId, p_match_date: input.date, p_opponent: input.opponent.trim(), p_venue: input.venue.trim() });
  if (r.error) return r;
  return rpc("set_participants", { p_match: input.matchId, p_players: input.players });
}

export const setWaiver = (matchId: string, playerId: string, waived: boolean, reason = "") =>
  rpc("set_participant_waiver", { p_match: matchId, p_player: playerId, p_waived: waived, p_reason: reason.trim() });

export interface ExpenseInput {
  expenseId: string | null; matchId: string; amount: string; category: string; description: string; paidBy: string;
  splitType: "all" | "selected" | "single";
  sharers: { player_id: string; adjustment: "none" | "fixed" | "waived" | "charged"; fixed_paise?: number | null; reason?: string }[];
  /** The form's own number (lib/save-key.ts). */
  saveKey?: string;
}

export async function saveExpense(x: ExpenseInput): Promise<Result> {
  const amount = parseRupees(x.amount);
  if (!amount || amount <= 0) return { error: "Enter the amount, like 1200." };
  if (!x.paidBy) return { error: "Choose who paid for this." };
  return rpc("save_expense", {
    p_expense: x.expenseId, p_match: x.matchId, p_amount_paise: amount, p_category: x.category, p_description: x.description,
    p_paid_by: x.paidBy, p_split_type: x.splitType, p_sharers: x.sharers,
  }, x.saveKey);
}

export const deleteExpense = (expenseId: string) => rpc("delete_expense", { p_expense: expenseId });
/**
 * Finalize, then ask our server to send each player who owes his QR code on WhatsApp (paying by QR;
 * the website does this itself). The match is already final, so a failed message never shows as an error.
 */
export async function finalizeMatch(matchId: string): Promise<Result> {
  const r = await rpc("finalize_match", { p_match: matchId });
  if (!r.error) void api("/api/v1/matches/notify-due", { body: { matchId } }).catch(() => {});
  return r;
}
export const deleteMatch = (matchId: string) => rpc("delete_match", { p_match: matchId });
export const reopenMatch = (matchId: string) => rpc("reopen_match", { p_match: matchId });
export const archiveMatch = (matchId: string) => rpc("archive_match", { p_match: matchId });

// Payments (src/lib/actions/payments.ts). Approving and "not received" tell the player on WhatsApp, so they go through our server.

export async function claimPayment(x: { teamId: string; amount: string; how: string; utr: string; proof?: string | null }): Promise<Result> {
  const amount = parseRupees(x.amount);
  const utr = cleanUtr(x.utr);
  if (!amount || amount <= 0) return { error: "Enter the amount you paid." };
  if (!PAY_OPTIONS.some((o) => o.value === x.how)) return { error: "Pick how you paid." };
  const cash = x.how === "cash";
  // UPI needs a screenshot or the 12-digit UTR (section T); a UTR, when given, must be the 12 digits.
  if (!cash && utr !== "" && !isValidUtr(utr)) {
    return { error: "The UPI reference (UTR) is the 12-digit number in your payment's details." };
  }
  if (!cash && utr === "" && !x.proof) return { error: PROOF_TEXT.needOne };
  return rpc("claim_payment", {
    p_team: x.teamId, p_amount_paise: amount, p_method: cash ? "cash" : "upi", p_app: cash ? null : x.how,
    p_utr: cash || utr === "" ? null : utr, p_proof: cash ? null : x.proof ?? null,
  });
}

/** Approve; `method` approves it as cash or UPI when he paid another way than he said (4aa). */
export async function confirmPayment(paymentId: string, method?: "cash" | "upi"): Promise<Result> {
  const r = await api("/api/v1/payments/confirm", { body: method ? { paymentId, method } : { paymentId } });
  return r.error ? { error: r.error } : { ok: true };
}

export async function rejectPayment(paymentId: string, reason: string, neverArrived: boolean): Promise<Result> {
  const r = await api("/api/v1/payments/reject", { body: { paymentId, reason, neverArrived } });
  return r.error ? { error: r.error } : { ok: true };
}

/** Before he records a UPI payment: others it may be the same as (2 Jan 2027). Only a warning, so no answer means none. */
export async function recordDoubts(teamId: string, playerId: string, proof: string | null, note: string): Promise<Doubt[]> {
  try {
    const { data, error } = await supabase.rpc("record_doubts", { p_team: teamId, p_player: playerId, p_proof: proof, p_note: note.trim() || null });
    return error ? [] : ((data ?? []) as Doubt[]);
  } catch { return []; }
}

export async function recordPayment(x: {
  teamId: string; playerId: string; direction: "in" | "out"; method: "upi" | "cash"; amount: string; date: string; note?: string;
  /** The player's screenshot (section T2), UPI only. */
  proof?: string | null;
  /** The form's own number (lib/save-key.ts). */
  saveKey?: string;
}): Promise<Result> {
  const amount = parseRupees(x.amount);
  if (!x.playerId) return { error: "Choose the player." };
  if (!amount || amount <= 0) return { error: "Enter the amount." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return { error: "Pick the date." };
  // Through our server (11 Dec 2026, 4v), like the website: it records, then tells the player on WhatsApp
  // (payment recorded / paid back in cash / paid back by UPI with the screenshot).
  const r = await api("/api/v1/payments/record", { method: "POST", body: {
    teamId: x.teamId, playerId: x.playerId, direction: x.direction, method: x.method, amount: x.amount, date: x.date,
    note: (x.note ?? "").trim(), proof: x.method === "upi" ? x.proof ?? "" : "", saveKey: x.saveKey ?? "",
  } });
  return "error" in r && r.error ? { error: maybeSaved(r.error, x.saveKey) } : { ok: true };
}

export const restorePayment = (paymentId: string) => rpc("restore_payment", { p_payment: paymentId });

export async function recordHandover(x: { teamId: string; from: string; amount: string; method: "upi" | "cash" }): Promise<Result> {
  const amount = parseRupees(x.amount);
  if (!amount || amount <= 0) return { error: "Enter the amount you received." };
  return rpc("record_handover", { p_team: x.teamId, p_from: x.from, p_amount_paise: amount, p_method: x.method, p_note: "" });
}

export const settleWriteOff = (paymentId: string, method: "upi" | "cash") => rpc("settle_write_off", { p_payment: paymentId, p_method: method });

// Write-offs (src/lib/actions/teams.ts writeOffDues): direct.

export async function writeOffDues(x: { teamId: string; playerId: string; kind: string; reason: string; cover: string }): Promise<Result> {
  if (x.kind !== "forgive" && x.kind !== "give_up") return { error: "Choose Forgive or Give up." };
  if (!x.reason.trim()) return { error: x.kind === "forgive" ? "Give a reason, e.g. “Birthday” or “Hard month”." : "Give a reason, e.g. “Left the company”." };
  if (x.cover !== "team" && !x.cover.startsWith("player:")) return { error: "Choose who covers it." };
  return rpc("write_off_dues", {
    p_team: x.teamId, p_player: x.playerId, p_reason: x.reason.trim(), p_kind: x.kind,
    p_cover: x.cover === "team" ? "team" : "player", p_bearer: x.cover === "team" ? null : x.cover.slice("player:".length),
  });
}

// Adjustments (src/lib/actions/adjustments.ts). Adding, cancelling and settling tell players on WhatsApp, so they go through our server.

async function viaApi(path: `/api/v1/${string}`, body: unknown): Promise<Result> {
  const r = await api(path, { body });
  return r.error ? { error: r.error } : { ok: true };
}
export const addAdjustment = (x: { matchId: string; kind: "extra" | "refund"; amount: string; category: string; reason: string; paidBy: string; players: string[] | null; confirmBig: boolean }) =>
  viaApi("/api/v1/adjustments", x);
export const closeAdjustment = (adjustmentId: string, how: "cancel" | "mistake", note: string) => viaApi("/api/v1/adjustments/close", { adjustmentId, how, note });
export const settleAdjustment = (adjustmentId: string, count: boolean, note: string) => viaApi("/api/v1/adjustments/settle", { adjustmentId, count, note });
export const questionAdjustment = (adjustmentId: string, note: string) => rpc("question_adjustment", { p_adj: adjustmentId, p_reason: note.trim() });
export const answerQuestion = (questionId: string, note: string) => rpc("answer_question", { p_question: questionId, p_answer: note.trim() });
export const withdrawQuestion = (questionId: string) => rpc("withdraw_question", { p_question: questionId });

// Your account (src/app/profile/number, src/app/profile/delete, EmailRow.tsx)

/** Step 1 of a number change: the confirm link goes to your trusted email (our server holds the key). */
export async function requestNumberChange(phone: string): Promise<Result> {
  const r = await api("/api/v1/account/number", { body: { phone } });
  return r.error ? { error: r.error } : { ok: true };
}
export const cancelNumberChange = () => rpc("cancel_number_change");

/** Step 3: a WhatsApp code to the new number. */
export async function sendNewNumberCode(targetDigits: string): Promise<Result> {
  const { error } = await supabase.auth.updateUser({ phone: "+" + targetDigits });
  if (!error) return { ok: true };
  return { error: error.status === 429 ? "Too many codes asked for. Please wait a few minutes and try again."
    : error.message && !/database error|unexpected/i.test(error.message) ? error.message
    : "We couldn't send the code. Tap the email link again, or start over." };
}

export async function confirmNewNumber(targetDigits: string, code: string): Promise<Result> {
  if (!/^[0-9]{6}$/.test(code)) return { error: "Enter the 6-digit code from WhatsApp." };
  const { error } = await supabase.auth.verifyOtp({ phone: "+" + targetDigits, token: code, type: "phone_change" });
  if (error) return { error: "That code didn't work. Check it, or ask for a new one." };
  // The notices (old and new number, email) go now; the database queued them.
  await api("/api/v1/account/number-changed", { body: {} });
  return { ok: true };
}

/** Something that looks like an email, checked without patterns that slow down on long input. */
export function looksLikeEmail(v: string) {
  if (v.length > 254 || /\s/.test(v)) return false;
  const at = v.indexOf("@");
  if (at < 1 || at !== v.lastIndexOf("@")) return false;
  const domain = v.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  return dot > 0 && domain.length - dot - 1 >= 2;
}

const EMAIL_TAKEN = "That email already belongs to another CricSplit account.";

/** Add or change your email: Supabase emails a link (to both addresses when replacing one). The link opens the website. */
export async function setEmail(email: string, current: string | null): Promise<Result> {
  const next = email.trim().toLowerCase();
  if (!looksLikeEmail(next)) return { error: "That email doesn't look right." };
  if (next === current) return { error: "That's already your email." };
  // On another account already, also written another way (a Gmail address without its dots)? The database refuses it too.
  if ((await supabase.rpc("email_in_use", { p_email: next })).data === true) return { error: EMAIL_TAKEN };
  const { error } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: `${CONFIG.site}/auth/confirm?next=${encodeURIComponent("/profile")}` });
  if (!error) return { ok: true };
  if (error.code === "email_exists" || /already.*registered/i.test(error.message)) return { error: EMAIL_TAKEN };
  if (error.status === 429) return { error: "Too many emails asked for. Please wait a while and try again." };
  // Refused by the database: the WhatsApp confirmation ran out, most likely.
  if (error.status && error.status >= 500) return { error: "Confirm it's you again with a WhatsApp code, then send the link." };
  return { error: "We couldn't send the email. Please try again." };
}

/** Asking for the same new email again sends fresh links and cancels the old ones. */
export async function resendEmail(pending: string): Promise<Result> {
  const { error } = await supabase.auth.updateUser({ email: pending }, { emailRedirectTo: `${CONFIG.site}/auth/confirm?next=${encodeURIComponent("/profile")}` });
  if (!error) return { ok: true };
  return { error: error.status === 429 ? "Please wait a minute before asking again." : "We couldn't send it. Please try again." };
}

export async function cancelEmailChange(): Promise<Result> {
  const { error } = await supabase.rpc("cancel_email_change");
  return error ? { error: "We couldn't cancel it. Please try again." } : { ok: true };
}

/**
 * Delete my account. The photo goes first (while the login still exists to authorise it).
 * Then the database erases everything at once, or records the request and finishes it once nothing is owed.
 */
export async function deleteMyAccount(avatarUrl: string | null): Promise<{ error: string } | { deleted: boolean }> {
  const { data: fresh } = await supabase.rpc("recently_signed_in");
  if (!fresh) return { error: "Confirm it's you first: we'll send a code on WhatsApp. (The confirmation lasts 10 minutes.)" };
  const photo = storagePath(avatarUrl, "avatars");
  if (photo) {
    await supabase.storage.from("avatars").remove([photo]);
    await supabase.rpc("set_my_avatar", { p_avatar_url: null });
  }
  const { data, error } = await supabase.rpc("request_account_deletion");
  if (error) return { error: friendly(error) };
  return { deleted: data === "deleted" };
}
export const cancelDeletion = () => rpc("cancel_account_deletion");

// Admin (src/lib/actions/admin.ts): the database checks is_admin and the fresh code every time.

export const adminRenameTeam = (teamId: string, name: string) => rpc("admin_rename_team", { p_team: teamId, p_name: name.trim() });
export const adminSetCaptain = (teamId: string, playerId: string) =>
  playerId ? rpc("admin_set_captain", { p_team: teamId, p_player: playerId }) : Promise.resolve<Result>({ error: "Pick the new captain." });
export const adminFixPlayer = (playerId: string, name: string, phone: string) => rpc("admin_fix_player", { p_player: playerId, p_full_name: name.trim(), p_phone: phone.trim() });
export const adminMergePlayers = (keep: string, remove: string) => rpc("admin_merge_players", { p_keep: keep, p_remove: remove });
export const adminRefreshGrades = () => rpc("admin_refresh_grades");
export type AppSwitchKey = "teams_open" | "matches_open" | "signups_open" | "last_seen_captains" | "advance_open" | "reverse_open" | "availability_open" | "one_team_only" | "give_up_open";
export const adminSetSwitch = (key: AppSwitchKey, on: boolean) => rpc("admin_set_switch", { p_key: key, p_on: on });
export const adminSetCanCreateTeams = (playerId: string, on: boolean) => rpc("admin_set_can_create_teams", { p_player: playerId, p_on: on });
export const adminEndAnnouncement = (id: string) => rpc("admin_end_announcement", { p_id: id });

/** Delete a player's account for them (a request received by email). Photo first, then the database. */
export async function adminDeletePlayer(playerId: string, avatarUrl: string | null): Promise<Result> {
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) return { error: "Admins only." };
  const photo = storagePath(avatarUrl, "avatars");
  const { data, error } = await supabase.rpc("admin_request_deletion", { p_player: playerId });
  if (error) return { error: friendly(error) };
  if (photo) await supabase.storage.from("avatars").remove([photo]);
  return data === "deleted" ? { ok: true } : { error: "Requested. It finishes by itself once they've paid what they owe or the captain writes it off." };
}

export async function adminPostAnnouncement(x: { title: string; body: string; place: string; until: string }): Promise<Result> {
  const title = x.title.trim(), body = x.body.trim(), until = x.until.trim();
  if (title.length < 3) return { error: "Add a short title." };
  if (body.length < 3) return { error: "Add the message." };
  if (!["both", "landing", "home"].includes(x.place)) return { error: "Choose where it shows." };
  if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return { error: "Pick a valid end date." };
  return rpc("admin_post_announcement", { p_title: title, p_body: body, p_place: x.place, p_ends_at: until ? `${until}T23:59:59+05:30` : null });
}

export async function adminUndoContactChange(id: number, checked: boolean): Promise<Result> {
  if (!checked) return { error: "Tick the box once you've checked with the player." };
  return rpc("admin_undo_contact_change", { p_id: id });
}

export async function adminSetAppVersion(x: { platform: "android" | "ios"; min: string; latest: string; message: string; url: string }): Promise<Result> {
  const pattern = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
  if (!pattern.test(x.min.trim()) || !pattern.test(x.latest.trim())) return { error: "Write versions like 1.2.0." };
  const url = x.url.trim();
  if (url && !/^https:\/\/\S+$/.test(url)) return { error: "The update link must start with https://." };
  return rpc("admin_set_app_version", { p_platform: x.platform, p_min: x.min.trim(), p_latest: x.latest.trim(), p_message: x.message.trim() || null, p_url: url || null });
}

/** Reminders send WhatsApp messages, so they go through our server. */
export async function adminRunReminders(): Promise<Result> {
  const r = await api("/api/v1/admin/reminders", { body: {} });
  return r.error ? { error: r.error } : { ok: true };
}

/** The match PDF, made on our server, saved on the phone and offered to share (WhatsApp, Files, email…). */
export async function adminMatchPdf(matchId: string): Promise<Result> {
  const res = await api<{ name: string; base64: string }>("/api/v1/admin/statement", { body: { matchId } });
  if (!("name" in res)) return { error: res.error ?? "Couldn't make the PDF" };
  const r = res;
  try {
    const file = new File(Paths.cache, r.name);
    if (file.exists) file.delete();
    file.create();
    file.write(Uint8Array.from(atob(r.base64), (ch) => ch.charCodeAt(0)));
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", dialogTitle: r.name, UTI: "com.adobe.pdf" });
    return { ok: true };
  } catch {
    return { error: "The PDF was made but couldn't be opened on this phone." };
  }
}

export async function removeAvatar(oldUrl: string | null): Promise<Result> {
  const res = await rpc("set_my_avatar", { p_avatar_url: null });
  if (res.error) return res;
  const old = storagePath(oldUrl, "avatars");
  if (old) void supabase.storage.from("avatars").remove([old]);
  return { ok: true };
}

// Account safety (security round, group 2; src/lib/actions/sessions.ts). The email code needs the server's key.

/** Emails a 6-digit code to the account's own email (number unused 6 months, or a new admin login). */
export async function sendMyEmailCode(): Promise<Result> {
  const r = await api("/api/v1/account/email-code", { method: "POST" });
  return r.error !== undefined ? { error: r.error } : { ok: true };
}

/** Checks the emailed code. */
export async function checkMyEmailCode(code: string): Promise<Result> {
  if (!/^[0-9]{6}$/.test(code)) return { error: "Enter the 6-digit code from the email." };
  const r = await api("/api/v1/account/email-code/check", { body: { code } });
  return r.error !== undefined ? { error: r.error } : { ok: true };
}

/** Ends every OTHER login of this account; this phone stays logged in (Your logins). */
export const logOutOthers = () => rpc("log_out_everywhere");

// Reports and money disputes (security round 3b; src/lib/actions/reports.ts). The database checks who may report what,
// the reasons and the limits (5 a day).

export async function raiseReport(x: { target: "payment" | "match" | "player"; id: string; reason: string; note: string; shareProof?: boolean }): Promise<Result> {
  if (!x.reason) return { error: "Pick what the problem is." };
  return rpc("raise_report", {
    p_target_kind: x.target, p_target: x.id, p_reason: x.reason, p_note: x.note.trim() || null, p_share_proof: x.shareProof === true,
  });
}

export const withdrawReport = (id: string) => rpc("withdraw_report", { p_id: id });

/** "Take it back" (4ac): the player withdraws his own payment while it's In Review (the database checks the rest). */
export const takeBackPayment = (paymentId: string) => rpc("take_back_payment", { p_payment: paymentId });

/**
 * Admin: warn, hold for 14 days, ban, or lift (security round 3a; adminSetStanding on the website). The database checks it's
 * the admin and logs it; the player is emailed by the daily run (the website sends it at once).
 */
const STANDING = {
  warn: { fn: "admin_warn", arg: "p_reason" },
  hold: { fn: "admin_hold", arg: "p_reason" },
  ban: { fn: "admin_ban", arg: "p_reason" },
  lift: { fn: "admin_lift", arg: "p_note" },
} as const;
export async function adminSetStanding(what: keyof typeof STANDING, playerId: string, reason: string): Promise<Result> {
  const step = STANDING[what];
  if (!step) return { error: "Pick warn, hold, ban or lift." };
  const text = reason.trim();
  if (text.length < 5) return { error: what === "lift" ? "Add a short note (at least 5 characters)." : "Give a reason (at least 5 characters)." };
  return rpc(step.fn, { p_player: playerId, [step.arg]: text });
}

/** Team join link (W27): make it (or keep the live one), switch it off, and answer who asked to join. Direct calls. */
export const shareJoinLink = (teamId: string) => rpc("share_join_link", { p_team: teamId });
export const stopJoinLink = (teamId: string) => rpc("stop_join_link", { p_team: teamId });
export async function answerJoinRequest(requestId: string, approve: boolean): Promise<Result & { gone?: boolean }> {
  const { data, error } = await supabase.rpc("answer_join_request", { p_request: requestId, p_approve: approve });
  if (error) return { error: friendly(error) };
  if (data === false) return { error: "That request was already answered.", gone: true };
  return { ok: true };
}

/** Ask to start a team (W30; website askToStartTeam): checked here first, then by the database. */
export async function askToStartTeam(input: { name: string; city: string; players: string; heard: string }): Promise<Result> {
  const name = input.name.trim();
  const city = input.city.trim();
  const bad = checkText("teamName", name) ?? checkText("text", city, TEAM_REQUEST_LIMITS.city);
  if (bad) return { error: bad };
  if (!city) return { error: "Enter your city." };
  const n = /^[0-9]{1,3}$/.test(input.players.trim()) ? Number(input.players.trim()) : 0;
  if (n < TEAM_REQUEST_LIMITS.minPlayers) return { error: "Enter roughly how many players you have (at least 2)." };
  if (!input.heard) return { error: "Choose how you heard about CricSplit." };
  const { data: max } = await supabase.rpc("default_team_max");
  if (typeof max === "number" && n > max) return { error: `${playersLimitText(max)}.` };
  // Through our server: it also tells the admin by email and WhatsApp (1 Jan 2027).
  const r = await api("/api/v1/teams/request", { body: { name, city, players: String(n), heard: input.heard } });
  return r.error ? { error: r.error } : { ok: true };
}

/** Push notifications (0.6.0): switch a group on or off for all my phones. Account safety can't be switched off. */
export const setPushGroup = (group: string, on: boolean) => rpc("set_push_group", { p_group: group, p_on: on });
export const registerPushToken = (token: string, platform: "android" | "ios") => rpc("register_push_token", { p_token: token, p_platform: platform });
export const forgetPushToken = (token: string) => rpc("forget_push_token", { p_token: token });
