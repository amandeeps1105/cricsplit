import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IS_BETA } from "@/config/app";
import { messagingConfigFromEnv, rupeesText, sendTemplate, WhatsAppSendError, type TemplateKind } from "@/lib/whatsapp";
import { sendAccountNotices, sendAdminAlerts } from "@/lib/account-notice";
import { emailConfigFromEnv } from "@/lib/email";
import { sendNotReceived } from "@/lib/not-received";
import { SendLine, type SendResult } from "@/lib/send-line";
import { APP } from "@/config/app";
import { payQrUrl } from "@/lib/server/pay-qr";
import { serverLog } from "@/lib/server/log";
import { payNote } from "@shared/upi";
import { matchOwedMessage, recordedMessage, type MatchOwed, type RecordedPayment } from "@/lib/payment-messages";
import { PROOF_BUCKET, PROOF_LINK_SECONDS } from "@/lib/server/payment-proof";

/**
 * WhatsApp messages from CricSplit: payment approved, payment not received, team invite, dues reminders.
 * Every attempt is logged (sent, failed or skipped) and never stops the action it
 * belongs to. The message text and full number are never logged.
 */

type LogArgs = {
  p_template: Exclude<TemplateKind, "account_changed" | "admin_team_request" | `team_request_${string}`>; p_player: string; p_team: string; p_match?: string | null; p_stage?: number | null;
  p_amount_paise?: number | null; p_key?: string | null;
};

/** Beta's made-up test players (90000 000xx) never get real messages. */
export function isBetaTestNumber(phone: string) {
  return IS_BETA && /^(91)?90000000\d\d$/.test(phone.replace(/\D/g, ""));
}

async function deliver(
  supabase: SupabaseClient, phone: string, kind: TemplateKind, body: string[], log: LogArgs, urlSuffix?: string, headerImage?: string,
): Promise<SendResult> {
  const config = messagingConfigFromEnv();
  let status: "sent" | "failed" | "skipped" = "sent";
  let answered = true;
  let detail: string | null = null;
  let metaId: string | null = null;
  if (!config) {
    status = "skipped";
    detail = "WhatsApp isn't set up here";
  } else if (isBetaTestNumber(phone)) {
    status = "skipped";
    detail = "Beta test number";
  } else {
    try {
      metaId = await sendTemplate(phone, kind, body, config, urlSuffix, fetch, headerImage);
    } catch (e) {
      status = "failed";
      detail = e instanceof WhatsAppSendError ? e.message.slice(0, 300) : "Could not reach WhatsApp";
      // Too slow, unreachable or broken on their side. Anything else is an answer (e.g. a number not on WhatsApp).
      answered = e instanceof WhatsAppSendError && e.status < 500;
    }
  }
  await supabase.rpc("log_message", { ...log, p_status: status, p_detail: detail, p_meta_id: metaId });
  return answered ? status : "no_answer";
}

/** After the captain/treasurer approves a payment. */
export async function notifyPaymentApproved(supabase: SupabaseClient, paymentId: string) {
  try {
    const { data } = await supabase.rpc("payment_message_data", { p_payment: paymentId });
    const d = (data ?? [])[0] as
      | { player_id: string; team_id: string; phone: string | null; first_name: string; approver_name: string; amount_paise: number; team_name: string; left_paise: number }
      | undefined;
    if (!d?.phone) return;
    await deliver(supabase, d.phone, "payment_approved",
      [d.first_name || "there", d.approver_name || "Your captain", rupeesText(Number(d.amount_paise)), d.team_name, rupeesText(Number(d.left_paise))],
      { p_template: "payment_approved", p_player: d.player_id, p_team: d.team_id, p_amount_paise: Number(d.amount_paise) });
  } catch {
    /* never block the approval */
  }
}

/**
 * After the captain/treasurer records a payment (owner, 11 Dec 2026): money in → "payment recorded";
 * a pay-back in cash → "money sent"; by UPI → "money sent" with the captain's screenshot as the
 * picture (a 5-minute private link Meta downloads once; the owner agreed the player may see it).
 */
export async function notifyPaymentRecorded(supabase: SupabaseClient, paymentId: string) {
  try {
    const { data } = await supabase.rpc("recorded_payment_message_data", { p_payment: paymentId });
    const d = (data ?? [])[0] as (RecordedPayment & { player_id: string; team_id: string; phone: string | null }) | undefined;
    if (!d?.phone) return;
    const m = recordedMessage(d);
    if (!m) return;
    const log = { p_template: m.kind, p_player: d.player_id, p_team: d.team_id, p_amount_paise: Number(d.amount_paise) };
    // No real send (tests, Beta's made-up numbers): logged as skipped, no screenshot link made.
    if (m.kind !== "money_sent_screenshot" || !messagingConfigFromEnv() || isBetaTestNumber(d.phone)) {
      await deliver(supabase, d.phone, m.kind, m.body, log);
      return;
    }
    const { data: signed } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(m.proofPath, PROOF_LINK_SECONDS);
    if (!signed?.signedUrl) {
      await supabase.rpc("log_message", { ...log, p_status: "failed", p_detail: "Couldn't get the screenshot" });
      return;
    }
    await deliver(supabase, d.phone, m.kind, m.body, log, undefined, signed.signedUrl);
  } catch {
    /* never block recording */
  }
}

/** After a payment is marked Not received, or reversed because the money never arrived. */
export async function notifyNotReceived(supabase: SupabaseClient, paymentId: string) {
  try {
    await sendNotReceived(supabase, paymentId, { whatsapp: messagingConfigFromEnv(), skipNumber: isBetaTestNumber });
  } catch {
    /* never block marking it */
  }
}

/** After the captain adds a player who isn't registered yet (once per player and team). */
export async function notifyInvite(supabase: SupabaseClient, teamId: string, playerId: string) {
  try {
    const { data } = await supabase.rpc("invite_message_data", { p_team: teamId, p_player: playerId });
    const d = (data ?? [])[0] as { phone: string; first_name: string; captain_name: string; team_name: string } | undefined;
    if (!d?.phone) return;
    await deliver(supabase, d.phone, "team_invite", [d.first_name || "there", d.captain_name || "Your captain", d.team_name],
      { p_template: "team_invite", p_player: playerId, p_team: teamId });
  } catch {
    /* never block adding the player */
  }
}

/**
 * After the captain adds, cancels or corrects an adjustment (or the admin settles
 * one): tell each player who shares it, except whoever made the change.
 */
export async function notifyAmountChanged(supabase: SupabaseClient, adjustmentId: string) {
  try {
    const { data } = await supabase.rpc("adjustment_message_data", { p_adj: adjustmentId });
    for (const d of (data ?? []) as {
      player_id: string; team_id: string; match_id: string; phone: string; first_name: string; match_text: string;
      change_text: string; delta_paise: number; owed_paise: number;
    }[]) {
      const delta = Number(d.delta_paise);
      await deliver(supabase, d.phone, "amount_changed",
        [d.first_name || "there", d.match_text, d.change_text, `${delta < 0 ? "−" : "+"}₹${rupeesText(Math.abs(delta))}`, rupeesText(Number(d.owed_paise))],
        { p_template: "amount_changed", p_player: d.player_id, p_team: d.team_id, p_match: d.match_id, p_amount_paise: delta },
        `matches/${d.match_id}`);
    }
  } catch {
    /* never block the change */
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "4 Nov" from "2026-11-04". */
const dayMonth = (iso: string) => {
  const [, mo, d] = iso.split("-").map(Number);
  return mo && d ? `${d} ${MONTHS[mo - 1]}` : iso;
};

type MatchDue = {
  player_id: string; team_id: string; phone: string; first_name: string; team_name: string; opponent: string | null;
  match_date: string; share_paise: number; owed_paise: number; pay_ref: string | null; payee_name: string; payee_upi: string;
};

/** The WhatsApp body values and the QR details for one player (pure, for tests). */
export function matchDueMessage(d: MatchDue) {
  const owed = Number(d.owed_paise);
  const share = Number(d.share_paise);
  const matchText = `${d.team_name}${d.opponent ? ` v ${d.opponent}` : ""} on ${dayMonth(d.match_date)}`;
  // The note names this match when the amount is only for it; otherwise the team.
  const note = payNote({
    payRef: d.pay_ref, payer: d.first_name, team: d.team_name,
    matches: owed <= share ? [{ opponent: d.opponent, match_date: d.match_date, left_paise: owed }] : [],
  });
  return {
    body: [d.first_name || "there", matchText, rupeesText(share), rupeesText(owed), d.payee_name.split(" ")[0] || "your treasurer"],
    qr: { upiId: d.payee_upi, payeeName: d.payee_name, amountPaise: owed, note },
    urlSuffix: `teams/${d.team_id}/pay`,
  };
}

/**
 * Paying by QR (28 Nov 2026): after a match is finalized, every player who owes gets his own
 * QR code on WhatsApp (amount and reference filled in), and a button back to Pay to say how he
 * paid. Waits for Meta to approve the template (WHATSAPP_MATCH_DUE=on). Never blocks finalizing.
 */
export async function notifyMatchDue(supabase: SupabaseClient, matchId: string) {
  if (process.env.WHATSAPP_MATCH_DUE !== "on") return { sent: 0, failed: 0, skipped: 0 };
  const line = new SendLine();
  // Not tried because WhatsApp stopped answering: kept in the message list as failed, so nobody thinks it went out.
  const notTried = (log: LogArgs) => supabase.rpc("log_message", { ...log, p_status: "failed", p_detail: "Not tried: WhatsApp wasn't answering" });
  try {
    const { data, error } = await supabase.rpc("match_due_message_data", { p_match: matchId });
    if (error) return line.counts;
    const log = (d: MatchDue): LogArgs =>
      ({ p_template: "match_due", p_player: d.player_id, p_team: d.team_id, p_match: matchId, p_amount_paise: Number(d.owed_paise) });
    // No picture link means no server key here: nothing can be sent.
    const due = ((data ?? []) as MatchDue[]).map((d) => { const m = matchDueMessage(d); return { d, m, image: payQrUrl(APP.url, m.qr) }; })
      .filter((x) => !!x.image);
    const left = await line.send(due, ({ d, m, image }) => deliver(supabase, d.phone, "match_due", m.body, log(d), m.urlSuffix, image!));
    for (const { d } of left) await notTried(log(d));
  } catch {
    /* never block finalizing */
  }
  // Players the team owes for this match (paid upfront): told too (owner, 11 Dec 2026). Not the collector.
  try {
    const { data } = await supabase.rpc("match_owed_message_data", { p_match: matchId });
    type Owed = MatchOwed & { player_id: string; phone: string };
    const log = (d: Owed): LogArgs =>
      ({ p_template: "match_owed", p_player: d.player_id, p_team: d.team_id, p_match: matchId, p_amount_paise: Number(d.owed_paise) });
    const left = await line.send((data ?? []) as Owed[], (d) => {
      const m = matchOwedMessage(d);
      return deliver(supabase, d.phone, "match_owed", m.body, log(d), m.urlSuffix);
    });
    for (const d of left) await notTried(log(d));
  } catch {
    /* never block finalizing */
  }
  return line.counts;
}

interface DueReminder {
  player_id: string; team_id: string; match_id: string; stage: number; amount_paise: number;
  phone: string; first_name: string; team_name: string;
}

/**
 * Sends every reminder that's due, 5 at a time; stops if WhatsApp doesn't answer 3 times in a row. `key` is the daily run's secret; without it the
 * caller must be the admin (the "Send due reminders now" button).
 */
export async function runReminders(supabase: SupabaseClient, key?: string) {
  const { data, error } = key
    ? await supabase.rpc("cron_due_reminders", { p_key: key })
    : await supabase.rpc("admin_due_reminders");
  if (error) throw new Error(error.message);
  const line = new SendLine();
  const left = await line.send((data ?? []) as DueReminder[], (r) => deliver(supabase, r.phone, "dues_reminder",
    [r.first_name || "there", r.team_name, rupeesText(Number(r.amount_paise))],
    { p_template: "dues_reminder", p_player: r.player_id, p_team: r.team_id, p_match: r.match_id, p_stage: r.stage,
      p_amount_paise: Number(r.amount_paise), p_key: key ?? null },
    `teams/${r.team_id}/pay`));
  // The ones not tried aren't logged: they're still due, so the next run sends them.
  if (line.down) serverLog(`reminders stopped: WhatsApp isn't answering, ${left.length} left for the next run`, { area: "whatsapp", level: "warn", sent: line.counts.sent, waiting: left.length });
  return { ...line.counts, waiting: left.length };
}

/**
 * "Your UPI ID was changed" notices (WhatsApp + email). Right after a change for
 * the signed-in player; with the daily run's key, anything still waiting.
 * The WhatsApp part waits for Meta to approve the template
 * (WHATSAPP_ACCOUNT_NOTICE=on); email needs RESEND_API_KEY.
 */
export async function notifyAccountChanges(supabase: SupabaseClient, key?: string) {
  try {
    return await sendAccountNotices(supabase, {
      whatsapp: process.env.WHATSAPP_ACCOUNT_NOTICE === "on" ? messagingConfigFromEnv() : null,
      teamRequestWhatsapp: messagingConfigFromEnv(),
      email: emailConfigFromEnv(),
      skipNumber: isBetaTestNumber,
    }, key);
  } catch {
    /* never block the change; the daily run tries again */
    return { sent: 0, failed: 0, skipped: 0 };
  }
}

/**
 * Tells the admin about a new request to start a team (owner, 1 Jan 2027): email, and WhatsApp once Meta approves the template
 * (WHATSAPP_ADMIN_TEAM_REQUEST=on). `daily`: the 11 am run, which also lists the requests that waited overnight.
 * Never stops the request: it's saved, and the bell shows it.
 */
export async function notifyAdminRequests(supabase: SupabaseClient, daily = false) {
  const none = { sent: 0, failed: 0, skipped: 0 };
  const key = process.env.CRON_SECRET;
  if (!key) return none;
  try {
    if (daily) {
      const { error } = await supabase.rpc("cron_remind_team_requests", { p_key: key });
      if (error) throw new Error(error.message);
    }
    return await sendAdminAlerts(supabase, {
      whatsapp: null,
      adminWhatsapp: process.env.WHATSAPP_ADMIN_TEAM_REQUEST === "on" ? messagingConfigFromEnv() : null,
      email: emailConfigFromEnv(),
      skipNumber: isBetaTestNumber,
    }, key);
  } catch (e) {
    serverLog(`telling the admin about a team request failed: ${e instanceof Error ? e.message : String(e)}`, { area: "reminders" });
    return none;
  }
}
