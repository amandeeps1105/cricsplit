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
