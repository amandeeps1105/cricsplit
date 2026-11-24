import { apiRoute, json } from "@/lib/server/api";
import { EMAIL_VERIFY_LIVE } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/me: who this login is (the player id), so the app can check its token works,
 * and which website switches the app should follow (adding an email is on or off).
 */
export const GET = apiRoute(async (_request, { supabase }) => {
  const { data } = await supabase.rpc("me");
  return json({ playerId: (data as string | null) ?? null, emailVerify: EMAIL_VERIFY_LIVE });
});
