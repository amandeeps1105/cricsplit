import { apiRoute, json } from "@/lib/server/api";

export const dynamic = "force-dynamic";

/** GET /api/v1/me: who this login is (the player id), so the app can check its token works. */
export const GET = apiRoute(async (_request, { supabase }) => {
  const { data } = await supabase.rpc("me");
  return json({ playerId: (data as string | null) ?? null });
});
