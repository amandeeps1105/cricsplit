import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyWebhook, WebhookVerificationError } from "@/lib/auth/webhook";
import { codeLimitRefusal, BANNED_NUMBER, type CodeLimitAnswer, type CodeLimitCheck } from "@/lib/auth/code-limit";
import { codeTarget, phoneChangeRefusal, type AllowedCheck, type SmsHookPayload } from "@/lib/auth/phone-change-guard";
import { serverLog } from "@/lib/server/log";
import { friendlyWhatsAppError, maskPhone, sendOtpViaWhatsApp, whatsappConfigFromEnv, WhatsAppSendError } from "@/lib/whatsapp";

/**
 * Supabase Auth "Send SMS" hook. Supabase calls this with the login code;
 * we deliver it on WhatsApp instead of SMS (no DLT registration needed).
 * Only Supabase can call it successfully: every request must carry a valid
 * signature made with SEND_SMS_HOOK_SECRET.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Asks the database whether a number-change code may go out. The server key
 * (CRON_SECRET, also kept in Supabase Vault) proves it's us asking.
 */
function allowedCheck(): AllowedCheck | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = process.env.CRON_SECRET;
  if (!url || !anon || !key) return null;
  const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  return async (userId, newPhone) => {
    const { data, error } = await db.rpc("phone_code_allowed", { p_user: userId, p_new_phone: newPhone, p_key: key });
    if (error) throw new Error(error.message);
    return data === true;
  };
}

/** Counts the code against the per-number and site-wide limits (same server key). */
function limitCheck(): CodeLimitCheck | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = process.env.CRON_SECRET;
  if (!url || !anon || !key) return null;
  const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  return async (phone) => {
    const { data, error } = await db.rpc("login_code_allowed", { p_phone: phone, p_key: key });
    if (error) throw new Error(error.message);
    return data as CodeLimitAnswer;
  };
}

/**
 * The login page calls this when someone taps the number box, so the first code of the day isn't slow: this server and the
 * database's code check are awake by the time Supabase calls POST (28 Dec 2026). It sends, counts and tells nothing: a wrong
 * key is refused before anything is read or written.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && anon) {
    const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    await db.rpc("login_code_allowed", { p_phone: "", p_key: "wake" }).then(() => {}, () => {});
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

function hookError(status: number, message: string) {
  // Supabase shows this message to the person signing in, so keep it friendly.
  // It must come back with HTTP 200: Supabase ignores the body of a 4xx/5xx
  // reply and shows "Invalid payload sent to hook" instead.
  return NextResponse.json({ error: { http_code: status, message } }, { status: 200 });
}

export async function POST(request: Request) {
  const secret = process.env.SEND_SMS_HOOK_SECRET;
  if (!secret) {
    serverLog("[send-sms] SEND_SMS_HOOK_SECRET is not set", { area: "login" });
    return hookError(500, "Login codes are temporarily unavailable. Please try again later.");
  }

  const rawBody = await request.text();
  try {
    verifyWebhook(
      rawBody,
      {
        id: request.headers.get("webhook-id"),
        timestamp: request.headers.get("webhook-timestamp"),
        signature: request.headers.get("webhook-signature"),
      },
      secret,
    );
  } catch (e) {
    if (e instanceof WebhookVerificationError) return hookError(401, "Unauthorized");
    throw e;
  }

  let payload: SmsHookPayload;
  try {
    payload = JSON.parse(rawBody) as SmsHookPayload;
  } catch {
    return hookError(400, "Bad request");
  }
  // Adding or changing a number (e.g. on a Google account) sends the code to the
  // new number, which Supabase passes as user.new_phone; a normal login uses user.phone.
  const { phone, change } = codeTarget(payload);
  const otp = payload.sms?.otp ?? "";

  // G3: no code to a new number until the email link for it was tapped.
  const refusal = await phoneChangeRefusal(payload, change ? allowedCheck() : null);
  if (refusal) {
    serverLog(`[send-sms] number change refused for ${maskPhone(phone)}`, { area: "login", level: "warn", result: "number_change_refused" });
    return hookError(403, refusal);
  }

  // Too many codes for this number, or for the whole site (a bot cycling numbers).
  const limited = await codeLimitRefusal(phone, limitCheck(), (m) => serverLog(m, { area: "login", result: "limit_not_checked" }));
  if (limited === BANNED_NUMBER) {
    // A banned account (403, so the screen doesn't say "too many attempts").
    serverLog(`[send-sms] code refused for ${maskPhone(phone)}`, { area: "login", level: "warn", result: "banned" });
    return hookError(403, limited);
  }
  if (limited) {
    serverLog(`[send-sms] code limit reached for ${maskPhone(phone)}`, { area: "login", level: "warn", result: "limit_reached" });
    return hookError(429, limited);
  }

  try {
    await sendOtpViaWhatsApp(phone, otp, whatsappConfigFromEnv());
  } catch (e) {
    const status = e instanceof WhatsAppSendError ? e.status : 500;
    const metaCode = e instanceof WhatsAppSendError ? e.metaCode : undefined;
    serverLog(`[send-sms] failed for ${maskPhone(phone)}: ${(e as Error).message}`, { area: "login", result: "code_not_sent", status, code: metaCode });
    return hookError(status >= 500 ? 502 : 400, friendlyWhatsAppError(metaCode));
  }

  return NextResponse.json({}, { status: 200 });
}
