import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * WhatsApp delivery reports (Meta's webhook). Meta signs each call with the app
 * secret: header "X-Hub-Signature-256: sha256=<hex HMAC of the raw body>".
 */
export function metaSignatureOk(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!m) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  const given = Buffer.from(m[1], "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** A message WhatsApp couldn't deliver: its id and Meta's error code (131026 = the number can't get WhatsApp). */
export interface FailedDelivery { id: string; code: number | null }

/** The failed deliveries in one webhook call (everything else is ignored). */
export function failedDeliveries(body: unknown): FailedDelivery[] {
  const out: FailedDelivery[] = [];
  const entries = (body as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const statuses = (change as { value?: { statuses?: unknown[] } })?.value?.statuses;
      if (!Array.isArray(statuses)) continue;
      for (const s of statuses as { id?: unknown; status?: unknown; errors?: { code?: unknown }[] }[]) {
        if (s?.status !== "failed" || typeof s.id !== "string" || s.id.length > 200) continue;
        const code = s.errors?.[0]?.code;
        out.push({ id: s.id, code: typeof code === "number" ? code : null });
      }
    }
  }
  return out.slice(0, 100);
}

/** A message WhatsApp delivered, or the player read (section Q: the ticks on Admin → Messages). */
export interface DeliveryUpdate { id: string; status: "delivered" | "read"; at: string | null }

/** The delivered and read reports in one webhook call. Meta's timestamp is Unix seconds, as text. */
export function deliveryUpdates(body: unknown): DeliveryUpdate[] {
  const out: DeliveryUpdate[] = [];
  const entries = (body as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const statuses = (change as { value?: { statuses?: unknown[] } })?.value?.statuses;
      if (!Array.isArray(statuses)) continue;
      for (const s of statuses as { id?: unknown; status?: unknown; timestamp?: unknown }[]) {
        if ((s?.status !== "delivered" && s?.status !== "read") || typeof s.id !== "string" || s.id.length > 200) continue;
        const secs = Number(s.timestamp);
        const at = Number.isFinite(secs) && secs > 1_600_000_000 && secs < 4_000_000_000 ? new Date(secs * 1000).toISOString() : null;
        out.push({ id: s.id, status: s.status, at });
      }
    }
  }
  return out.slice(0, 100);
}

/**
 * Meta's error code in a failed message's detail, in plain words (Admin → Messages).
 * Our own send errors keep their text; webhook failures read "WhatsApp couldn't deliver it (<code>)".
 */
const FAIL_REASONS: Record<number, string> = {
  131026: "This number can't get WhatsApp messages (not on WhatsApp, or an old app)",
  131047: "More than 24 hours since the player last messaged CricSplit",
  131049: "WhatsApp held it back: the player gets too many business messages",
  131050: "The player stopped marketing messages from CricSplit",
  131051: "WhatsApp doesn't support this kind of message",
  131053: "The picture couldn't be sent",
  131056: "Too many messages to this number too quickly",
  130472: "WhatsApp is testing something on this player's number",
  131000: "Something went wrong at WhatsApp",
  131042: "A billing problem on the WhatsApp account",
  131048: "WhatsApp limited sending because of spam reports",
  130429: "Too many messages at once (WhatsApp's speed limit)",
  132000: "The message didn't match its approved template",
  132001: "The template isn't approved or doesn't exist",
  132015: "WhatsApp paused this template (low quality)",
  132016: "WhatsApp turned this template off (low quality)",
};
export function failReason(detail: string | null): string | null {
  if (!detail) return null;
  const m = /^WhatsApp couldn't deliver it \((\d+|\?)\)$/.exec(detail);
  if (!m) return detail;
  const code = Number(m[1]);
  return FAIL_REASONS[code] ?? `WhatsApp couldn't deliver it (code ${m[1]})`;
}
