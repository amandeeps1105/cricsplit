import { apiError, apiRoute, json } from "@/lib/server/api";
import { runDueReminders } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

/** POST /api/v1/admin/reminders: the admin sends every reminder that's due now (WhatsApp needs the server). */
export const POST = apiRoute(async (_request, { supabase }) => {
  const result = await runDueReminders(supabase);
  return result.error ? apiError(result.error) : json({ ok: true });
});
