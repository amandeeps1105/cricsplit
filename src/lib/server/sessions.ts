import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { APP } from "@/config/app";
import { emailConfigFromEnv, sendEmail } from "@/lib/email";
import { notifyAccountChanges } from "@/lib/notify";

/**
 * Logins (security round, group 2). Shared by the website's actions and the app's
 * /api/v1/account/* routes, so both say the same things.
 */

export type SessionKind = "app" | "web";
/** What a login must do before anything else: an email code (number unused 6 months), or the admin's email code. */
export type EmailCheck = "dormant" | "admin" | null;
export interface SessionState { ended: boolean; check: EmailCheck }

/** Says which kind of login this is (the newest of each kind wins) and what it still needs. */
export async function claimSession(supabase: SupabaseClient, kind: SessionKind): Promise<SessionState> {
  const { data, error } = await supabase.rpc("claim_session", { p_kind: kind });
  if (error) return { ended: false, check: null };   // never lock anyone out over a blip
  const d = (data ?? {}) as { ended?: boolean; check?: string | null };
  return { ended: d.ended === true, check: d.check === "dormant" || d.check === "admin" ? d.check : null };
}

/** Right after logging in: the "new login" email goes out now (the daily run sends any left over). */
export async function afterLogin(supabase: SupabaseClient) {
  await notifyAccountChanges(supabase);
}

/** Sends a 6-digit code to the account's own email. Only the server holds the key that makes codes. */
export async function sendEmailCode(supabase: SupabaseClient): Promise<ActionResult> {
  const key = process.env.CRON_SECRET;
  const email = emailConfigFromEnv();
  if (!key || !email) return { error: "Email codes aren't available right now. Email hello@cricsplit.com and we'll help." };
  const { data, error } = await supabase.rpc("start_email_check", { p_key: key });
  if (error) return { error: friendly(error) };
  const r = ((data ?? []) as { email: string; code: string; first_name: string | null; reason: string }[])[0];
  if (!r) return { error: "Something went wrong. Please try again." };
  const why = r.reason === "admin"
    ? "Someone (hopefully you) is opening the CricSplit admin pages."
    : "Your CricSplit number hadn't been used for over 6 months, so we're checking it's still you.";
  try {
    await sendEmail(r.email, `${r.code} is your CricSplit email code`, [
      `Hi ${r.first_name || "there"},`,
      "",
      why,
      "",
      `Your code is ${r.code}. It works for 10 minutes.`,
      "",
      `Didn't try to log in? Don't share this code. Email ${APP.supportEmail} so we can protect your account.`,
      "",
      "CricSplit",
    ].join("\n"), email);
  } catch {
    return { error: "We couldn't send the email. Please try again in a minute." };
  }
  return { ok: true };
}

const CODE_ANSWERS: Record<string, string> = {
  wrong: "That code didn't work. Check it, or ask for a new one.",
  expired: "That code has expired. Ask for a new one.",
  too_many: "Too many wrong tries. Ask for a new code.",
  none: "Ask for a code first.",
};

/** Checks the emailed code. */
export async function checkEmailCode(supabase: SupabaseClient, code: string): Promise<ActionResult> {
  if (!/^[0-9]{6}$/.test(code)) return { error: "Enter the 6-digit code from the email." };
  const { data, error } = await supabase.rpc("verify_email_check", { p_code: code });
  if (error) return { error: friendly(error) };
  return data === "ok" ? { ok: true } : { error: CODE_ANSWERS[String(data)] ?? "Something went wrong. Please try again." };
}

/** Ends every login of this account, this one too. */
export async function logOutEverywhere(supabase: SupabaseClient): Promise<ActionResult> {
  const { error } = await supabase.rpc("log_out_everywhere");
  if (error) return { error: friendly(error) };
  return { ok: true };
}

export interface LoginRow { kind: SessionKind | null; label: string; created_at: string; last_active_at: string; this_one: boolean }

export async function myLogins(supabase: SupabaseClient): Promise<LoginRow[]> {
  const { data } = await supabase.rpc("my_logins");
  return (data ?? []) as LoginRow[];
}
