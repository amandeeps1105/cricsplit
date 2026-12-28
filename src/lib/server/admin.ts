import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { runReminders } from "@/lib/notify";

/** Admin: send every reminder that's due now (the daily run does this at 11 am on Live). Shared with the app's route. */
export async function runDueReminders(supabase: SupabaseClient): Promise<ActionResult> {
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) return { error: "Admins only." };
  try {
    const c = await runReminders(supabase);
    if (c.waiting > 0) {
      return { error: `WhatsApp isn't answering. Sent ${c.sent}, failed ${c.failed}, not tried ${c.waiting}. The rest go out with the next daily run.` };
    }
    if (c.failed > 0) return { error: `Sent ${c.sent}, failed ${c.failed}, skipped ${c.skipped}. See the list below.` };
    return { ok: true };
  } catch (e) {
    return { error: friendly({ message: e instanceof Error ? e.message : "" }) };
  }
}
