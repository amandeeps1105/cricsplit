"use server";

import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { APP } from "@/config/app";
import { emailConfigFromEnv, sendEmail } from "@/lib/email";
import { formatPhone } from "@/lib/format";
import { notifyAccountChanges } from "@/lib/notify";

/**
 * Step 1 of a number change: the database checks everything and makes a one-time
 * link, which we email to the player's trusted address. Only the server holds the
 * key that makes links, so nobody can skip the email.
 */
export async function requestNumberChange(_: ActionResult, form: FormData): Promise<ActionResult> {
  const digits = String(form.get("phone") ?? "").replace(/\D/g, "");
  if (!/^(91)?[6-9]\d{9}$/.test(digits)) return { error: "Enter your new 10-digit mobile number." };
  const key = process.env.CRON_SECRET;
  const email = emailConfigFromEnv();
  if (!key || !email) return { error: "Changing your number isn't available yet. Email hello@cricsplit.com and we'll help." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_number_change", { p_new_phone: digits.slice(-10), p_key: key });
  if (error) return { error: friendly(error) };
  const r = ((data ?? []) as { token: string; email: string; first_name: string; target: string }[])[0];
  if (!r) return { error: "Something went wrong. Please try again." };

  const link = `${APP.url}/account/confirm-change?t=${r.token}`;
  try {
    await sendEmail(r.email, "Confirm your new CricSplit number", [
      `Hi ${r.first_name || "there"},`,
      "",
      `You asked to change your CricSplit login number to ${formatPhone(r.target)}.`,
      "",
      "To confirm, open this link and press Confirm (it works for 1 hour):",
      link,
      "",
      "Then go back to CricSplit and enter the WhatsApp code we send to the new number.",
      "",
      `Didn't ask for this? Don't open the link, and email ${APP.supportEmail} straight away.`,
      "",
      "CricSplit",
    ].join("\n"), email);
  } catch {
    await supabase.rpc("cancel_number_change");
    return { error: "We couldn't send the email. Please try again in a few minutes." };
  }
  return { ok: true };
}

export async function cancelNumberChange(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_number_change");
  if (error) return { error: friendly(error) };
  return { ok: true };
}

/** After the code to the new number was entered: send the notices now (the database queued them). */
export async function numberChanged(): Promise<void> {
  const supabase = await createClient();
  await notifyAccountChanges(supabase);
}
