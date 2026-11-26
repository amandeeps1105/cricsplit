import { apiError, apiRoute, json } from "@/lib/server/api";
import { sendEmailCode } from "@/lib/server/sessions";

export const dynamic = "force-dynamic";

/** POST /api/v1/account/email-code: emails a 6-digit code (number unused 6 months, or the admin). */
export const POST = apiRoute(async (_request, { supabase }) => {
  const result = await sendEmailCode(supabase);
  return result.error ? apiError(result.error) : json({ ok: true });
});
