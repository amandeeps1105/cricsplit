import { LOGIN_TEXT } from "@shared/login";

/**
 * Login code limits (25 Nov 2026). Before the WhatsApp code sender sends a code,
 * the database counts it: 5 an hour and 10 a day per number, 300 an hour for the
 * whole site (limits in `rate_limits`). See `login_code_allowed()`.
 *
 * If the count can't be checked (database down, settings missing) the code still
 * goes, so a hiccup can't lock every player out; Supabase's own limits and the
 * bot check on the login screen still apply. The failure is logged.
 */

export type CodeLimitAnswer = "ok" | "number" | "busy" | "denied" | "banned";
export type CodeLimitCheck = (phone: string) => Promise<CodeLimitAnswer>;

export const TOO_MANY_FOR_NUMBER = "Too many codes for this number. Please wait an hour and try again.";
export const SITE_BUSY = "Lots of people are logging in right now. Please try again in a few minutes.";
/** A banned account (3a): the usual "can't send a code" words, so strangers can't tell. The player has the email. */
export const NUMBER_REFUSED = LOGIN_TEXT.held;

/** null: send it. Otherwise the message to show instead. */
export async function codeLimitRefusal(
  phone: string,
  check: CodeLimitCheck | null,
  log: (message: string) => void = console.error,
): Promise<string | null> {
  if (!check) {
    log("[send-sms] code limit not checked: settings missing");
    return null;
  }
  let answer: CodeLimitAnswer;
  try {
    answer = await check(phone);
  } catch (e) {
    log(`[send-sms] code limit not checked: ${(e as Error).message}`);
    return null;
  }
  if (answer === "number") return TOO_MANY_FOR_NUMBER;
  if (answer === "busy") return SITE_BUSY;
  if (answer === "banned") return NUMBER_REFUSED;
  if (answer !== "ok") log(`[send-sms] code limit not checked: ${answer}`);
  return null;
}
