import type { SupabaseClient } from "@supabase/supabase-js";
import { APP } from "../config/app";
import { EmailSendError, sendEmail, type EmailConfig } from "./email";
import { sendTemplate, WhatsAppSendError, type WhatsAppConfig } from "./whatsapp";

/**
 * "Your CricSplit UPI ID / login number / email was changed" notices, by WhatsApp
 * and email (G1, G4). Number and email changes go to the old and the new places. The database queues one for every change, so it
 * goes out even if the change didn't come through the app. Every attempt is
 * logged per channel; a failure never undoes the change.
 */

export type NoticeKind = "upi_changed" | "upi_removed" | "phone_changed" | "email_changed" | "email_added" | "new_login";

/** A waiting notice and everywhere it goes (for number and email changes: the old and the new). */
export interface Notice {
  id: number; player_id: string; kind: NoticeKind; created_at: string;
  first_name: string | null; phones: string[] | null; emails: string[] | null;
  /** new_login: the device, e.g. "Chrome on Android". */
  detail?: string | null;
}

const WHAT: Record<Exclude<NoticeKind, "new_login">, { thing: string; done: string }> = {
  upi_changed: { thing: "UPI ID", done: "changed" },
  upi_removed: { thing: "UPI ID", done: "removed" },
  phone_changed: { thing: "login number", done: "changed" },
  email_changed: { thing: "email", done: "changed" },
  email_added: { thing: "email", done: "added" },
};

const whenFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

/** "23 Nov 2026, 9:15 am" (India time). */
export function noticeTime(iso: string) {
  return whenFmt.format(new Date(iso));
}

/** The words of a notice. WhatsApp values match the template: name, what changed, when. */
export function noticeContent(n: Pick<Notice, "kind" | "created_at" | "first_name"> & { detail?: string | null }) {
  const name = n.first_name?.trim() || "there";
  const when = noticeTime(n.created_at);
  if (n.kind === "new_login") {
    // Login alerts go by email only (owner, 26 Nov 2026), plus the bell.
    const device = n.detail?.trim() || "a new device";
    return {
      whatsapp: [] as string[],
      subject: "New login to your CricSplit account",
      text: [
        `Hi ${name},`,
        "",
        `Your CricSplit account was logged in on ${device} on ${when} (India time).`,
        "",
        "If this was you, there's nothing to do.",
        `Not you? Open CricSplit, go to Profile, Your logins, and tap "Log out everywhere". Then email ${APP.supportEmail} so we can protect your account and your team's money.`,
        "",
        "CricSplit",
      ].join("\n"),
    };
  }
  const { thing, done } = WHAT[n.kind];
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
  const log = (n: Notice, channel: "whatsapp" | "email", status: Status, detail: string | null) => {
    counts[status] += 1;
    return supabase.rpc("log_account_notice", {
      p_notice: n.id, p_channel: channel, p_status: status, p_detail: detail, p_key: key ?? null,
    });
  };
  for (const n of (data ?? []) as Notice[]) {
    const words = noticeContent(n);
    // Login alerts never go by WhatsApp.
    const phones = n.kind === "new_login" ? [] : [...new Set((n.phones ?? []).filter(Boolean))];
    const emails = [...new Set((n.emails ?? []).filter(Boolean))];

    if (phones.length === 0 && n.kind !== "new_login") await log(n, "whatsapp", "skipped", "No number");
    for (const phone of phones) {
      if (!senders.whatsapp) await log(n, "whatsapp", "skipped", "WhatsApp notice template isn't on yet");
      else if (senders.skipNumber?.(phone)) await log(n, "whatsapp", "skipped", "Beta test number");
      else {
        try {
          await sendTemplate(phone, "account_changed", words.whatsapp, senders.whatsapp, undefined, senders.fetchImpl);
          await log(n, "whatsapp", "sent", null);
        } catch (e) {
          await log(n, "whatsapp", "failed", e instanceof WhatsAppSendError ? e.message : "Could not reach WhatsApp");
        }
      }
    }

    if (emails.length === 0) await log(n, "email", "skipped", "No confirmed email");
    for (const email of emails) {
      if (!senders.email) await log(n, "email", "skipped", "Email isn't set up here");
      else {
        try {
          await sendEmail(email, words.subject, words.text, senders.email, senders.fetchImpl);
          await log(n, "email", "sent", null);
        } catch (e) {
          await log(n, "email", "failed", e instanceof EmailSendError ? e.message : "Could not reach the email service");
        }
      }
    }
  }
  return counts;
}
