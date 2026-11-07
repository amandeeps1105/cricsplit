import { NextResponse } from "next/server";
import { verifyWebhook, WebhookVerificationError } from "@/lib/auth/webhook";
import { maskPhone, sendOtpViaWhatsApp, whatsappConfigFromEnv, WhatsAppSendError } from "@/lib/whatsapp";

/**
 * Supabase Auth "Send SMS" hook. Supabase calls this with the login code;
 * we deliver it on WhatsApp instead of SMS (no DLT registration needed).
 * Only Supabase can call it successfully: every request must carry a valid
 * signature made with SEND_SMS_HOOK_SECRET.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface HookPayload {
  user?: { phone?: string };
  sms?: { otp?: string };
}

function hookError(status: number, message: string) {
  // Supabase shows this message to the person signing in, so keep it friendly.
  return NextResponse.json({ error: { http_code: status, message } }, { status });
}

export async function POST(request: Request) {
  const secret = process.env.SEND_SMS_HOOK_SECRET;
  if (!secret) {
    console.error("[send-sms] SEND_SMS_HOOK_SECRET is not set");
    return hookError(500, "Login codes are temporarily unavailable. Please try again later.");
  }

  const rawBody = await request.text();
  try {
    verifyWebhook(
      rawBody,
      {
        id: request.headers.get("webhook-id"),
        timestamp: request.headers.get("webhook-timestamp"),
        signature: request.headers.get("webhook-signature"),
      },
      secret,
    );
  } catch (e) {
    if (e instanceof WebhookVerificationError) return hookError(401, "Unauthorized");
    throw e;
  }

  let payload: HookPayload;
  try {
    payload = JSON.parse(rawBody) as HookPayload;
  } catch {
    return hookError(400, "Bad request");
  }
  const phone = payload.user?.phone ?? "";
  const otp = payload.sms?.otp ?? "";

  try {
    await sendOtpViaWhatsApp(phone, otp, whatsappConfigFromEnv());
  } catch (e) {
    const status = e instanceof WhatsAppSendError ? e.status : 500;
    console.error(`[send-sms] failed for ${maskPhone(phone)}: ${(e as Error).message}`);
    return hookError(
      status >= 500 ? 502 : 400,
      "We couldn't send your code on WhatsApp. Check the number has WhatsApp and try again.",
    );
  }

  return NextResponse.json({}, { status: 200 });
}
