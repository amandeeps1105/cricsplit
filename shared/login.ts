/** Login wording, the same on the website and in the app. The database and Supabase Auth decide; these explain. */

/**
 * One wording for every number we won't send a code to (sign-ups paused, a number held
 * after moving off an account), so the login screen never tells a stranger which numbers
 * have or had a CricSplit account (26 Nov 2026).
 */
const NUMBER_REFUSED =
  "We can't send a code to this number right now. If your captain has added you, use the exact number they added. Otherwise, please try again later.";

/** Shown when a number isn't on CricSplit yet and the admin has paused new sign-ups. */
export const SIGNUPS_PAUSED = NUMBER_REFUSED;

export const LOGIN_TEXT = {
  badNumber: "Enter your 10-digit mobile number.",
  junkNumber: "That doesn't look like a real mobile number. Check it and try again.",
  /** Logging in before the code went out: Cloudflare may want a tick first (owner, 30 Dec 2026). */
  notSentYet: "Your code hasn't been sent yet. If there's a box to tick below, tick it first.",
  badCode: "Enter the 6-digit code from WhatsApp.",
  wrongCode: "That code didn't work. Check it, or ask for a new one.",
  tooMany: "Too many attempts. Please wait a few minutes and try again.",
  held: NUMBER_REFUSED,
  couldNotSend: "We couldn't send your code. Please try again.",
  botCheck: "The quick security check didn't finish. Please try again.",
  /** A banned account (security round 3a; owner's wording, 27 Nov 2026). */
  banned: "This account has been banned from CricSplit, so it can't be used. To find out why or to appeal, email hello@cricsplit.com.",
} as const;

/** Seconds before "Resend code" works again. */
export const RESEND_SECONDS = 30;

/**
 * What to tell someone whose code couldn't be sent. `signupsOpen` is only asked
 * when the error isn't "too many attempts" (a new number is refused while sign-ups are paused).
 */
export async function sendCodeErrorText(
  error: { status?: number; message?: string },
  signupsOpen: () => Promise<boolean>,
): Promise<string> {
  if (error.status === 429) return LOGIN_TEXT.tooMany;
  // The code sender refused a banned account (it says so in its own words).
  if (/banned from CricSplit/i.test(error.message ?? "")) return LOGIN_TEXT.banned;
  // The bot check (Turnstile) answer was missing, used or expired.
  if (/captcha/i.test(error.message ?? "")) return LOGIN_TEXT.botCheck;
  if (!(await signupsOpen())) return SIGNUPS_PAUSED;
  // e.g. a number just moved off an account is held for 7 days.
  if (/database error/i.test(error.message ?? "")) return LOGIN_TEXT.held;
  return error.message || LOGIN_TEXT.couldNotSend;
}

/** "+919876543210" -> "+91 9876543210" (as the code screen shows it). */
export function codeScreenNumber(e164: string) {
  return e164.replace(/^\+91/, "+91 ");
}

/** What to ask Supabase for a code: adds the bot check's answer only when there is one. */
export function codeRequest(phone: string, captchaToken: string | undefined) {
  return captchaToken === undefined ? { phone } : { phone, options: { captchaToken } };
}

/** One of the account's logins (my_logins): the phone app or a browser. */
export interface LoginRow { kind: "app" | "web" | null; label: string; created_at: string; last_active_at: string; this_one: boolean }

/** What the other logins are, so the "log out the others" button can say what it ends (Your logins). */
export function otherLoginsLabel(others: { kind: "app" | "web" | null }[]) {
  if (others.length === 1 && others[0].kind === "app") return { button: "Log out the app", what: "the CricSplit app" };
  if (others.length === 1 && others[0].kind === "web") return { button: "Log out the other browser", what: "the other browser" };
  return { button: "Log out your other logins", what: "your other logins" };
}
