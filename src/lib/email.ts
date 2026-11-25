/**
 * Plain emails from CricSplit through the Resend API (account notices).
 * Off until RESEND_API_KEY is set (never in tests: they pass a fake fetch).
 */
import "server-only";

export interface EmailConfig {
  apiKey: string;
  from: string;
  /** Resend's address; the browser tests point it at their fake. */
  endpoint?: string;
}

export function emailConfigFromEnv(): EmailConfig | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    from: process.env.EMAIL_FROM ?? "CricSplit <hello@cricsplit.com>",
    endpoint: process.env.RESEND_API_URL || undefined,
  };
}

export class EmailSendError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export async function sendEmail(
  to: string,
  subject: string,
  text: string,
  config: EmailConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!EMAIL_PATTERN.test(to)) throw new EmailSendError("Invalid email address", 400);
  const res = await fetchImpl(config.endpoint ?? "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: config.from, to: [to], subject, text }),
  });
  if (!res.ok) {
    // Resend's own message only: never the key or the address.
    let detail = "";
    try {
      const body = (await res.json()) as { name?: string; message?: string };
      detail = body.message ? ` (${body.name ?? res.status}: ${body.message})` : "";
    } catch {
      /* ignore */
    }
    throw new EmailSendError(`Email was refused${detail}`, res.status);
  }
}
