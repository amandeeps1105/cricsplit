import type { SupabaseClient } from "@supabase/supabase-js";
import { APP } from "../config/app";
import { EmailSendError, sendEmail, type EmailConfig } from "./email";
import { sendTemplate, WhatsAppSendError, type WhatsAppConfig } from "./whatsapp";

/**
 * "Your CricSplit UPI ID was changed" notices, by WhatsApp and email (G1; G4 adds
 * number and email changes). The database queues one for every change, so it
 * goes out even if the change didn't come through the app. Every attempt is
 * logged per channel; a failure never undoes the change.
 */

export type NoticeKind = "upi_changed" | "upi_removed";

export interface Notice {
  id: number; player_id: string; kind: NoticeKind; created_at: string;
  first_name: string | null; phone: string | null; email: string | null;
}

const WHAT: Record<NoticeKind, { thing: string; done: string }> = {
  upi_changed: { thing: "UPI ID", done: "changed" },
  upi_removed: { thing: "UPI ID", done: "removed" },
};

const whenFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

/** "23 Nov 2026, 9:15 am" (India time). */
export function noticeTime(iso: string) {
  return whenFmt.format(new Date(iso));
}

/** The words of a notice. WhatsApp values match the template: name, what changed, when. */
export function noticeContent(n: Pick<Notice, "kind" | "created_at" | "first_name">) {
  const { thing, done } = WHAT[n.kind];
  const name = n.first_name?.trim() || "there";
  const when = noticeTime(n.created_at);
  return {
    whatsapp: [name, thing, when],
    subject: `Your CricSplit ${thing} was ${done}`,
    text: [
      `Hi ${name},`,
      "",
      `The ${thing} on your CricSplit account was ${done} on ${when} (India time).`,
      "",
      "If this was you, there's nothing to do.",
      `Not you? Email ${APP.supportEmail} straight away so we can protect your account and your team's money.`,
      "",
      "CricSplit",
    ].join("\n"),
  };
}

type Status = "sent" | "failed" | "skipped";

export interface NoticeSenders {
  /** null: WhatsApp isn't set up, or the template isn't approved yet. */
  whatsapp: WhatsAppConfig | null;
  /** null: no Resend key yet. */
  email: EmailConfig | null;
  /** Beta's made-up players never get real messages. */
  skipNumber?: (phone: string) => boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Sends the waiting notices: your own (right after a change), or everyone's for
 * the daily run (with its key).
 */
export async function sendAccountNotices(supabase: SupabaseClient, senders: NoticeSenders, key?: string) {
  const counts = { sent: 0, failed: 0, skipped: 0 };
  const { data, error } = await supabase.rpc("claim_account_notices", { p_key: key ?? null });
  if (error) throw new Error(error.message);
  for (const n of (data ?? []) as Notice[]) {
    const words = noticeContent(n);

    let wa: Status = "sent";
    let waDetail: string | null = null;
    if (!n.phone) [wa, waDetail] = ["skipped", "No number"];
    else if (!senders.whatsapp) [wa, waDetail] = ["skipped", "WhatsApp notice template isn't on yet"];
    else if (senders.skipNumber?.(n.phone)) [wa, waDetail] = ["skipped", "Beta test number"];
    else {
      try {
        await sendTemplate(n.phone, "account_changed", words.whatsapp, senders.whatsapp, undefined, senders.fetchImpl);
      } catch (e) {
        [wa, waDetail] = ["failed", e instanceof WhatsAppSendError ? e.message : "Could not reach WhatsApp"];
      }
    }

    let em: Status = "sent";
    let emDetail: string | null = null;
    if (!n.email) [em, emDetail] = ["skipped", "No confirmed email"];
    else if (!senders.email) [em, emDetail] = ["skipped", "Email isn't set up here"];
    else {
      try {
        await sendEmail(n.email, words.subject, words.text, senders.email, senders.fetchImpl);
      } catch (e) {
        [em, emDetail] = ["failed", e instanceof EmailSendError ? e.message : "Could not reach the email service"];
      }
    }

    for (const [channel, status, detail] of [["whatsapp", wa, waDetail], ["email", em, emDetail]] as const) {
      counts[status] += 1;
      await supabase.rpc("log_account_notice", {
        p_notice: n.id, p_channel: channel, p_status: status, p_detail: detail, p_key: key ?? null,
      });
    }
  }
  return counts;
}
