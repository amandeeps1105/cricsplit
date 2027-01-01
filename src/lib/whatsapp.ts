/**
 * Sends a login code using an approved WhatsApp "authentication" template
 * (with a copy-code button) through the WhatsApp Cloud API.
 */
import "server-only";
import { isTimeout, WAIT_MS } from "./wait-limits";

export interface WhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
  template: string;
  language: string;
  apiVersion: string;
}

export function whatsappConfigFromEnv(): WhatsAppConfig {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId) {
    throw new Error("WhatsApp is not configured: set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
  }
  return {
    accessToken,
    phoneNumberId,
    template: process.env.WHATSAPP_OTP_TEMPLATE ?? "cricsplit_login",
    language: process.env.WHATSAPP_OTP_LANGUAGE ?? "en",
    apiVersion: process.env.WHATSAPP_API_VERSION ?? "v23.0",
  };
}

/** The request body for an authentication template with a copy-code button. */
export function otpTemplateMessage(phoneDigits: string, otp: string, template: string, language: string) {
  return {
    messaging_product: "whatsapp",
    to: phoneDigits,
    type: "template",
    template: {
      name: template,
      language: { code: language },
      components: [
        { type: "body", parameters: [{ type: "text", text: otp }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
      ],
    },
  };
}

export class WhatsAppSendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Meta's error code, e.g. 131030 (number not in the test recipient list). */
    readonly metaCode?: number,
  ) {
    super(message);
  }
}

/** What to tell the person logging in, by Meta error code. Never includes the code or token. */
export function friendlyWhatsAppError(metaCode: number | undefined): string {
  switch (metaCode) {
    case 131030:
      return "This number can't get CricSplit codes yet: our WhatsApp is still in test mode. Log in with Google for now.";
    case 131026:
    case 131021:
      return "We couldn't deliver a WhatsApp message to this number. Check it has WhatsApp and try again.";
    case 132001:
    case 132000:
    case 132012:
      return "Login codes are being set up. Please log in with Google for now.";
    case 190:
    case 10:
    case 200:
      return "Login codes are temporarily unavailable. Please log in with Google for now.";
    case 131047:
    case 130429:
    case 131056:
      return "Too many codes were sent just now. Please wait a few minutes and try again.";
    default:
      return "We couldn't send your code on WhatsApp. Check the number has WhatsApp and try again.";
  }
}

export async function sendOtpViaWhatsApp(
  phone: string,
  otp: string,
  config: WhatsAppConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const to = phone.replace(/[^0-9]/g, "");
  if (!/^[1-9][0-9]{7,14}$/.test(to)) throw new WhatsAppSendError("Invalid phone number", 400);
  if (!/^[0-9]{4,10}$/.test(otp)) throw new WhatsAppSendError("Invalid code", 400);
  await postMessage(otpTemplateMessage(to, otp, config.template, config.language), config, fetchImpl, WAIT_MS.whatsappCode);
}

/* ---------------------------------------------------------------------------
 * Utility templates (approved by Meta, English): payment approved, dues
 * reminder, team invite.
 * ------------------------------------------------------------------------- */

export const TEMPLATES = {
  payment_approved: "cricsplit_payment_approved",
  dues_reminder: "cricsplit_dues_reminder",
  team_invite: "cricsplit_team_invite",
  amount_changed: "cricsplit_amount_changed",
  /** "Your CricSplit <UPI ID / login number / email> was changed on <date>" (G4; owner submits it to Meta). */
  account_changed: "cricsplit_account_changed",
  /** "Your payment of ₹{{2}} to {{3}} was marked as not received by {{4}}. Reason: {{5}}" (H3, approved 23 Nov 2026). */
  payment_not_received: "cricsplit_payment_not_received",
  /**
   * Paying by QR (28 Nov 2026): image header = the player's QR code; "Hi {{1}}, {{2}} is finalized. Your share is
   * ₹{{3}} and you owe ₹{{4}} to {{5}}. …"; button "I've paid" → /{{1}}. Sent only with WHATSAPP_MATCH_DUE=on.
   */
  match_due: "cricsplit_match_due",
  /** A captain/treasurer recorded a player's payment (11 Dec 2026; words in src/lib/payment-messages.ts). */
  payment_recorded: "cricsplit_payment_recorded",
  /** The team paid a player back in cash (11 Dec 2026). */
  money_sent: "cricsplit_money_sent",
  /** The team paid a player back by UPI: image header = the captain's screenshot (11 Dec 2026). */
  money_sent_screenshot: "cricsplit_money_sent_screenshot",
  /** At finalizing, a player the team owes for this match (11 Dec 2026; with match_due, WHATSAPP_MATCH_DUE=on). */
  match_owed: "cricsplit_match_owed",
  /** Asking to start a team (W30; approved by Meta 15 Dec 2026; {{1}} first name, {{2}} team). Link buttons are fixed in Meta. */
  team_request_approved: "cricsplit_team_request_approved",
  team_request_waitlisted: "cricsplit_team_request_waitlisted",
  /** {{3}} = the reason, on one line. The name doesn't follow the other two on purpose (the owner's). */
  team_request_declined: "cricsplit_team_join_request_declined",
  /**
   * To the admin: somebody asks to start a team (1 Jan 2027). {{1}} admin's first name, {{2}} who, {{3}} team, {{4}} city,
   * {{5}} players. The button's address is fixed in Meta. Sent only with WHATSAPP_ADMIN_TEAM_REQUEST=on (once Meta approves it).
   */
  admin_team_request: "cricsplit_admin_team_request",
} as const;
export type TemplateKind = keyof typeof TEMPLATES;

/**
 * A value as WhatsApp accepts it: Meta refuses template values with line breaks,
 * tabs or long runs of spaces, which would make the message fail quietly. Hidden
 * characters go too, and very long values are cut short.
 */
export function messageText(text: string, max = 250) {
  const clean = String(text ?? "")
    .normalize("NFKC")
    .replace(/[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const cut = clean.length > max ? clean.slice(0, max - 1).trimEnd() + "…" : clean;
  return cut || "-";
}

/**
 * A template with plain-text body values and, optionally, the end of a dynamic link button
 * and a header image (a public https address Meta downloads).
 */
export function templateMessage(to: string, name: string, language: string, body: string[], urlSuffix?: string, headerImage?: string) {
  const components: object[] = [];
  if (headerImage) components.push({ type: "header", parameters: [{ type: "image", image: { link: headerImage } }] });
  components.push({ type: "body", parameters: body.map((text) => ({ type: "text", text: messageText(text) })) });
  if (urlSuffix) components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: urlSuffix }] });
  return { messaging_product: "whatsapp", to, type: "template", template: { name, language: { code: language }, components } };
}

/** "1,105" or "409.50": the amount as it appears after ₹ in a template. */
export function rupeesText(paise: number) {
  const r = paise / 100;
  return r.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 });
}

/** Template sending is on only when WhatsApp is set up (never in tests). */
export function messagingConfigFromEnv(): WhatsAppConfig | null {
  try {
    const c = whatsappConfigFromEnv();
    return { ...c, language: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en" };
  } catch {
    return null;
  }
}

export async function sendTemplate(
  phone: string,
  kind: TemplateKind,
  body: string[],
  config: WhatsAppConfig,
  urlSuffix?: string,
  fetchImpl: typeof fetch = fetch,
  headerImage?: string,
): Promise<string | null> {
  const to = phone.replace(/[^0-9]/g, "");
  if (!/^[1-9][0-9]{7,14}$/.test(to)) throw new WhatsAppSendError("Invalid phone number", 400);
  if (body.some((t) => !t.trim())) throw new WhatsAppSendError("Empty template value", 400);
  if (headerImage !== undefined && !/^https:\/\/[^\s]+$/.test(headerImage)) throw new WhatsAppSendError("Invalid image address", 400);
  return postMessage(templateMessage(to, TEMPLATES[kind], config.language, body, urlSuffix, headerImage), config, fetchImpl, WAIT_MS.whatsapp);
}

/** Sends a message; returns WhatsApp's message id (its delivery report later names it), if given. */
async function postMessage(message: object, config: WhatsAppConfig, fetchImpl: typeof fetch, waitMs: number): Promise<string | null> {
  let res: Response;
  try {
    res = await fetchImpl(
      `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(waitMs),
      },
    );
  } catch (e) {
    // Meta didn't answer in time: give up (see wait-limits.ts). Other network errors go up as before.
    if (isTimeout(e)) throw new WhatsAppSendError(`WhatsApp didn't answer within ${waitMs / 1000} seconds`, 504);
    throw e;
  }
  if (!res.ok) {
    // Meta's error code and message only: never the code, token or full number.
    let detail = "";
    let code: number | undefined;
    try {
      const body = (await res.json()) as { error?: { code?: number; message?: string } };
      code = body.error?.code;
      detail = body.error ? ` (${body.error.code}: ${body.error.message})` : "";
    } catch {
      /* ignore */
    }
    throw new WhatsAppSendError(`WhatsApp rejected the message${detail}`, res.status, code);
  }
  try {
    const body = (await res.json()) as { messages?: { id?: string }[] };
    const id = body.messages?.[0]?.id;
    return typeof id === "string" && id.length <= 200 ? id : null;
  } catch {
    return null;
  }
}

/** "919876543210" -> "91******3210", for logs. */
export function maskPhone(phone: string): string {
  const d = phone.replace(/[^0-9]/g, "");
  return d.length <= 6 ? "****" : d.slice(0, 2) + "*".repeat(d.length - 6) + d.slice(-4);
}
