import { createClient } from "@supabase/supabase-js";
import { safeEqual } from "@/lib/auth/safe-equal";
import { deliveryUpdates, failedDeliveries, metaSignatureOk } from "@/lib/whatsapp-webhook";
import { watchedFetch } from "@/lib/server/watched-fetch";

export const dynamic = "force-dynamic";

/**
 * WhatsApp delivery reports (Meta app → WhatsApp → Configuration → Webhook, field
 * "messages"). A team invite that never arrived marks the number "not on WhatsApp";
 * delivered and read reports become the ticks on Admin → Messages (section Q). Needs WHATSAPP_APP_SECRET (Meta app secret, to check
 * each call), WHATSAPP_WEBHOOK_VERIFY_TOKEN (any long random text, typed into Meta
 * too) and CRON_SECRET (proves the report to the database).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (url.searchParams.get("hub.mode") === "subscribe" && token && safeEqual(url.searchParams.get("hub.verify_token"), token)) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Not allowed", { status: 403 });
}

export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const key = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!appSecret || !key || !url || !anon) return new Response("Not configured", { status: 503 });
  const raw = await request.text();
  if (raw.length > 1_000_000 || !metaSignatureOk(raw, request.headers.get("x-hub-signature-256"), appSecret)) {
    return new Response("Not allowed", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: watchedFetch } });
  for (const f of failedDeliveries(body)) {
    await supabase.rpc("whatsapp_undeliverable", { p_key: key, p_meta_id: f.id, p_code: f.code });
  }
  for (const u of deliveryUpdates(body)) {
    await supabase.rpc("whatsapp_status", { p_key: key, p_meta_id: u.id, p_status: u.status, p_at: u.at });
  }
  // Always 200 once the signature is good, or Meta keeps retrying.
  return new Response("ok", { status: 200 });
}
