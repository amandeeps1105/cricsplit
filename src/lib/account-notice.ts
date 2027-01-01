import type { SupabaseClient } from "@supabase/supabase-js";
import { APP } from "../config/app";
import { EmailSendError, sendEmail, type EmailConfig } from "./email";
import { sendTemplate, WhatsAppSendError, type WhatsAppConfig } from "./whatsapp";
import { adminRequests, heardLabel, teamRequestDetail } from "@shared/team-requests";

/**
 * "Your CricSplit UPI ID / login number / email was changed" notices, by WhatsApp
 * and email (G1, G4). Number and email changes go to the old and the new places. The database queues one for every change, so it
 * goes out even if the change didn't come through the app. Every attempt is
 * logged per channel; a failure never undoes the change.
 */

export type StandingKind = "warning" | "hold" | "ban" | "hold_lifted" | "ban_lifted";
/** The admin's answer to "can I start a team?" (W30): its own WhatsApp template each, plus email. */
export type TeamRequestKind = "team_request_approved" | "team_request_waitlisted" | "team_request_declined";
/** To the admin about requests to start a team (1 Jan 2027): a new one (email + WhatsApp), and those still waiting the next day (email). */
export type AdminAlertKind = "admin_team_request" | "admin_requests_waiting";
export type NoticeKind = AdminAlertKind | TeamRequestKind | "upi_changed" | "upi_removed" | "phone_changed" | "email_changed" | "email_added" | "new_login" | StandingKind;

/** Notices that go by email only (plus the bell): login alerts and the admin's standing decisions (3a). */
const EMAIL_ONLY = new Set<NoticeKind>(["new_login", "warning", "hold", "ban", "hold_lifted", "ban_lifted", "admin_requests_waiting"]);
const isAdminAlert = (k: NoticeKind): k is AdminAlertKind => k === "admin_team_request" || k === "admin_requests_waiting";
const isTeamRequest = (k: NoticeKind): k is TeamRequestKind => k.startsWith("team_request_");
const isStanding = (k: NoticeKind): k is StandingKind => ["warning", "hold", "ban", "hold_lifted", "ban_lifted"].includes(k);
/** How long a hold lasts (the database decides; this only words the email). */
export const HOLD_DAYS = 14;

/** A waiting notice and everywhere it goes (for number and email changes: the old and the new). */
export interface Notice {
  id: number; player_id: string; kind: NoticeKind; created_at: string;
  first_name: string | null; phones: string[] | null; emails: string[] | null;
  /** new_login: the device, e.g. "Chrome on Android". Warnings, holds, bans, lifts: the admin's reason. Team requests: the team, then the reason on a new line. To the admin: the request(s), as JSON. */
  detail?: string | null;
}

const WHAT: Record<Exclude<NoticeKind, "new_login" | StandingKind | TeamRequestKind | AdminAlertKind>, { thing: string; done: string }> = {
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

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The admin's warning, hold, ban or lift, by email (owner, 26 Nov 2026: bell + email, no WhatsApp). */
function standingContent(kind: StandingKind, name: string, created: string, reason: string) {
  const until = dayFmt.format(new Date(new Date(created).getTime() + HOLD_DAYS * 86_400_000));
  const appeal = `If you think this is a mistake, email ${APP.supportEmail} and tell us why. We read every appeal.`;
  const words: Record<StandingKind, { subject: string; lines: string[] }> = {
    warning: {
      subject: "A warning on your CricSplit account",
      lines: [
        "CricSplit has given your account a warning.",
        `The reason: ${reason}`,
        "Nothing else changes, and you can use CricSplit as usual. The warning stays on your record for 12 months. If it happens again, your account may be put on hold or banned.",
        appeal,
      ],
    },
    hold: {
      subject: "Your CricSplit account is on hold",
      lines: [
        `Your CricSplit account is on hold until ${until}.`,
        `The reason: ${reason}`,
        "Until then you can log in, see your teams and matches, and pay what you owe, but you can't create or change anything else. If you're a captain, your team's treasurer runs the team meanwhile. The hold ends by itself.",
        appeal,
      ],
    },
    ban: {
      subject: "Your CricSplit account has been banned",
      lines: [
        "Your CricSplit account has been banned. You've been logged out everywhere and can't log in again, and your number can't be used for a new account.",
        `The reason: ${reason}`,
        "Any money you owe your team still stands. Settle it with your captain directly.",
        appeal,
      ],
    },
    hold_lifted: {
      subject: "The hold on your CricSplit account has been lifted",
      lines: ["The hold on your CricSplit account has been lifted. You can use everything again.", `Note from CricSplit: ${reason}`],
    },
    ban_lifted: {
      subject: "The ban on your CricSplit account has been lifted",
      lines: ["The ban on your CricSplit account has been lifted. You can log in again with your number.", `Note from CricSplit: ${reason}`],
    },
  };
  const w = words[kind];
  return { whatsapp: [] as string[], subject: w.subject, text: [`Hi ${name},`, "", ...w.lines.flatMap((l) => [l, ""]), "CricSplit"].join("\n") };
}

/** The answer to a team request. The WhatsApp values match the templates Meta approved on 15 Dec 2026. */
function teamRequestContent(kind: TeamRequestKind, name: string, detail: string | null | undefined) {
  const { team, reason } = teamRequestDetail(detail);
  const link = "https://cricsplit.com/teams/new";
  const words: Record<TeamRequestKind, { subject: string; lines: string[] }> = {
    team_request_approved: {
      subject: `You can start ${team} on CricSplit`,
      lines: [
        "Your request to start a team on CricSplit has been approved.",
        `Open CricSplit and tap Start a team to set up ${team}: ${link}`,
        "You can then add your players and create your first match.",
      ],
    },
    team_request_waitlisted: {
      subject: `${team} is on our list`,
      lines: [
        `Thanks for your request to start ${team} on CricSplit.`,
        "We're letting teams in a few at a time, and your request is on our list. We'll message you as soon as you can start your team.",
      ],
    },
    team_request_declined: {
      subject: `Your request to start ${team} on CricSplit`,
      lines: [
        `Your request to start ${team} on CricSplit wasn't approved.`,
        `The reason: ${reason}`,
        `You can send a new request from CricSplit (${link}), or email ${APP.supportEmail} if you have a question.`,
      ],
    },
  };
  const w = words[kind];
  return {
    whatsapp: kind === "team_request_declined" ? [name, team, reason] : [name, team],
    subject: w.subject,
    text: [`Hi ${name},`, "", ...w.lines.flatMap((l) => [l, ""]), "CricSplit"].join("\n"),
  };
}

/** To the admin: who wants to start which team. Answering is only possible logged in, so the link is all it needs. */
function adminAlertContent(kind: AdminAlertKind, name: string, detail: string | null | undefined) {
  const { n, list } = adminRequests(detail) ?? { n: 1, list: [] };
  const first = list[0];
  const about = (r: (typeof list)[number]) => `${r.city}, about ${r.players} players. Heard from: ${heardLabel(r.heard)}.`;
  const answer = `Approve, Not yet or Decline: ${APP.url}/admin/team-requests`;
  if (kind === "admin_team_request") {
    return {
      whatsapp: first ? [name, first.who, first.team, first.city, String(first.players)] : [],
      subject: first ? `New team request: ${first.team}` : "New team request",
      text: [`Hi ${name},`, "", ...(first ? [`${first.who} wants to start ${first.team}.`, about(first)] : ["Somebody wants to start a team."]), "", answer, "", "CricSplit"].join("\n"),
    };
  }
  return {
    whatsapp: [] as string[],
    subject: n === 1 ? `Still waiting for your answer: ${first?.team ?? "a team request"}` : `${n} team requests are waiting for your answer`,
    text: [
      `Hi ${name},`, "", n === 1 ? "This team request is still waiting for your answer:" : `These ${n} team requests are still waiting for your answer:`, "",
      ...list.flatMap((r) => [`${r.team}, asked by ${r.who} on ${noticeTime(r.asked)}`, about(r), ""]),
      ...(n > list.length ? [`And ${n - list.length} more.`, ""] : []),
      answer, "", "CricSplit",
    ].join("\n"),
  };
}

/** The words of a notice. WhatsApp values match the template: name, what changed, when. */
export function noticeContent(n: Pick<Notice, "kind" | "created_at" | "first_name"> & { detail?: string | null }) {
  const name = n.first_name?.trim() || "there";
  const when = noticeTime(n.created_at);
  if (isStanding(n.kind)) return standingContent(n.kind, name, n.created_at, n.detail?.trim() || "Not given");
  if (isAdminAlert(n.kind)) return adminAlertContent(n.kind, name, n.detail);
  if (isTeamRequest(n.kind)) return teamRequestContent(n.kind, name, n.detail);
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
        `Not you? Open CricSplit, go to Profile, Your logins, and tap "Log out everywhere else". Then email ${APP.supportEmail} so we can protect your account and your team's money.`,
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
  /** For the answers to team requests, whose templates are approved. Left out: same as `whatsapp`. */
  teamRequestWhatsapp?: WhatsAppConfig | null;
  /** For the admin's "new team request", whose template has its own switch. Left out: off. */
  adminWhatsapp?: WhatsAppConfig | null;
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
  const { data, error } = await supabase.rpc("claim_account_notices", { p_key: key ?? null });
  if (error) throw new Error(error.message);
  return sendNotices(supabase, (data ?? []) as Notice[], senders, key);
}

/** The admin's waiting messages about team requests: right after a request and in the daily run. Needs the server key. */
export async function sendAdminAlerts(supabase: SupabaseClient, senders: NoticeSenders, key: string) {
  const { data, error } = await supabase.rpc("claim_admin_alerts", { p_key: key });
  if (error) throw new Error(error.message);
  return sendNotices(supabase, (data ?? []) as Notice[], senders, key);
}

async function sendNotices(supabase: SupabaseClient, notices: Notice[], senders: NoticeSenders, key?: string) {
  const counts = { sent: 0, failed: 0, skipped: 0 };
  const log = (n: Notice, channel: "whatsapp" | "email", status: Status, detail: string | null, metaId: string | null = null) => {
    counts[status] += 1;
    return supabase.rpc("log_account_notice", {
      p_notice: n.id, p_channel: channel, p_status: status, p_detail: detail, p_key: key ?? null,
      // Meta's message id: the delivered/read ticks on Admin → Messages find the message by it.
      ...(metaId ? { p_meta_id: metaId } : {}),
    });
  };
  for (const n of notices) {
    const words = noticeContent(n);
    // Login alerts and standing notices never go by WhatsApp.
    const emailOnly = EMAIL_ONLY.has(n.kind);
    const phones = emailOnly ? [] : [...new Set((n.phones ?? []).filter(Boolean))];
    const emails = [...new Set((n.emails ?? []).filter(Boolean))];

    const team = isTeamRequest(n.kind);
    const whatsapp = isAdminAlert(n.kind) ? (senders.adminWhatsapp ?? null) : team && senders.teamRequestWhatsapp !== undefined ? senders.teamRequestWhatsapp : senders.whatsapp;

    if (phones.length === 0 && !emailOnly) await log(n, "whatsapp", "skipped", "No number");
    for (const phone of phones) {
      if (!whatsapp) await log(n, "whatsapp", "skipped", team ? "WhatsApp isn't set up here" : "WhatsApp notice template isn't on yet");
      else if (senders.skipNumber?.(phone)) await log(n, "whatsapp", "skipped", "Beta test number");
      else {
        try {
          const metaId = await sendTemplate(phone, isTeamRequest(n.kind) || n.kind === "admin_team_request" ? n.kind : "account_changed", words.whatsapp, whatsapp, undefined, senders.fetchImpl);
          await log(n, "whatsapp", "sent", null, metaId);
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
