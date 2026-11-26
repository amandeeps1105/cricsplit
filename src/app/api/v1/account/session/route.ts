import { apiRoute, json } from "@/lib/server/api";
import { afterLogin, claimSession } from "@/lib/server/sessions";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/account/session: right after logging in (and when the app comes back
 * to the front). This login is the app's: an older app login ends. Sends the "new
 * login" email. Answers { ended, check }: ended = log out now; check = "dormant"
 * (email code first) or "admin" (email code before admin screens).
 */
export const POST = apiRoute(async (_request, { supabase }) => {
  const state = await claimSession(supabase, "app");
  if (!state.ended) await afterLogin(supabase).catch(() => {});
  return json(state);
});
