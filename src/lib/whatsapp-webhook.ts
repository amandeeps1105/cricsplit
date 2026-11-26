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
