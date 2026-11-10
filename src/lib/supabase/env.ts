export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return { url, key };
}

/**
 * Login cookies last 400 days (the most browsers allow) and are renewed on
 * every visit, so a player stays logged in until he logs out.
 */
export const SESSION_COOKIE_OPTIONS = {
  maxAge: 400 * 24 * 60 * 60,
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};

/** On once WhatsApp login codes are being delivered; then Google users must verify a mobile number. */
export const PHONE_OTP_LIVE = process.env.NEXT_PUBLIC_WHATSAPP_OTP === "on";

/** On once email sending is set up in Supabase (custom SMTP); then players can add and verify an email. */
export const EMAIL_VERIFY_LIVE = process.env.NEXT_PUBLIC_EMAIL_VERIFY === "on";
