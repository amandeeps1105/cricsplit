import type { AuthError } from "@supabase/supabase-js";

/**
 * Supabase says this login no longer exists (ended elsewhere, or the account was
 * deleted). Network trouble isn't counted, so nobody is logged out by a blip.
 */
export function loginEnded(error: AuthError | null | undefined): boolean {
  if (!error) return false;
  return ["session_not_found", "user_not_found", "refresh_token_not_found", "bad_jwt"].includes(String(error.code ?? ""))
    || error.status === 401 || error.status === 403;
}

/**
 * "This browser was logged in" (no login details in it). Set while a login works and cleared by
 * Log out, account deletion and /auth/ended, so a login that was ended elsewhere and then dropped
 * by the browser still gets "You were logged out here" instead of a plain login page (27 Nov 2026).
 */
export const WAS_LOGGED_IN = "cs-in";

/** The names of this site's login cookies (Supabase's, which may be split into parts, and the login check). */
export function loginCookies(header: string | null): string[] {
  return (header ?? "").split(";").map((c) => c.split("=")[0].trim())
    .filter((n) => /^sb-.+-auth-token(\.\d+)?$/.test(n) || n === "cs-sid" || n === WAS_LOGGED_IN);
}
