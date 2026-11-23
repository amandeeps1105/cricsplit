/**
 * The WhatsApp code sender's check for number changes (G3). Supabase calls our
 * "Send SMS" hook for logins and for number changes alike. A code to a NEW number
 * on a login that already has a confirmed number is a number change: it's sent
 * only if the email link for that exact number was tapped in the last 15 minutes
 * (the database decides; the same rule also stops the change itself completing).
 */

export interface SmsHookPayload {
  user?: { id?: string; phone?: string; new_phone?: string; phone_confirmed_at?: string | null };
  sms?: { otp?: string; sms_type?: string };
}

/** Where the code goes, and whether it's a number change. */
export function codeTarget(payload: SmsHookPayload): { phone: string; change: boolean } {
  const current = (payload.user?.phone ?? "").replace(/\D/g, "");
  const next = (payload.user?.new_phone ?? "").replace(/\D/g, "");
  const type = payload.sms?.sms_type;
  // Newer Supabase says which kind of code it is; older ones only send new_phone for changes.
  const toNew = type ? type === "phone_change" : !!next;
  if (toNew && next) return { phone: next, change: !!current };
  return { phone: current || next, change: false };
}

export type AllowedCheck = (userId: string, newPhone: string) => Promise<boolean>;

/** null: send it. Otherwise the message to show instead. Fails closed. */
export async function phoneChangeRefusal(payload: SmsHookPayload, allowed: AllowedCheck | null): Promise<string | null> {
  const { phone, change } = codeTarget(payload);
  if (!change) return null;
  const userId = payload.user?.id;
  if (!userId || !allowed) return "Changing numbers isn't available right now. Please try again later.";
  try {
    if (await allowed(userId, phone)) return null;
  } catch {
    return "Changing numbers isn't available right now. Please try again later.";
  }
  return "Tap the link we emailed you first, then ask for the code again.";
}
