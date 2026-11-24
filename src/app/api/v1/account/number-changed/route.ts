import { apiRoute, json } from "@/lib/server/api";
import { numberChanged } from "@/lib/server/account";

export const dynamic = "force-dynamic";

/** POST /api/v1/account/number-changed: after the new number's code was entered, send the queued notices now. */
export const POST = apiRoute(async (_request, { supabase }) => {
  await numberChanged(supabase);
  return json({ ok: true });
});
