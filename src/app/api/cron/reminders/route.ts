import { createClient } from "@supabase/supabase-js";
import { notifyAccountChanges, runReminders } from "@/lib/notify";
import { safeEqual } from "@/lib/auth/safe-equal";

export const dynamic = "force-dynamic";

/**
 * Daily WhatsApp dues reminders (Vercel Cron, about 11 am India time on Live),
 * plus any "your UPI ID was changed" notice the app didn't manage to send.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>"; the same secret proves the
 * run to the database (it's stored in Supabase Vault as cricsplit_cron_key).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return new Response("Not allowed", { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return new Response("Not configured", { status: 500 });
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const notices = await notifyAccountChanges(supabase, secret);
    const counts = await runReminders(supabase, secret);
    // Warnings, holds and bans older than 12 months are forgotten (not while a ban lasts).
    await supabase.rpc("cron_forget_account_actions", { p_key: secret });
    // Closed reports and disputes are forgotten after 12 months (3b).
    await supabase.rpc("cron_forget_reports", { p_key: secret });
    return Response.json({ ...counts, notices });
  } catch {
    return new Response("Reminder run failed", { status: 500 });
  }
}
