import type { SupabaseClient } from "@supabase/supabase-js";
import { rupeesText, sendTemplate, WhatsAppSendError, type WhatsAppConfig } from "./whatsapp";

/**
 * WhatsApp "payment not received" (template cricsplit_payment_not_received, H3):
 * after a captain/treasurer marks a payment Not received, or reverses an approved
 * one because the money never arrived. Never for "my mistake" reversals (the
 * database returns nothing for those). Logged; never blocks the action.
 */

export interface NotReceivedData {
  player_id: string; team_id: string; phone: string; first_name: string; amount_paise: number;
  team_name: string; marked_by: string; reason: string;
}

/** The five body values and the end of the "Open CricSplit" link. */
export function notReceivedValues(d: NotReceivedData) {
  return {
    body: [
      d.first_name?.trim() || "there",
      rupeesText(Number(d.amount_paise)),
      d.team_name,
      d.marked_by?.trim() || "your treasurer",
      d.reason?.trim() || "No reason given",
    ],
    urlSuffix: `teams/${d.team_id}/pay`,
  };
}

export async function sendNotReceived(
  db: SupabaseClient,
  paymentId: string,
  opts: { whatsapp: WhatsAppConfig | null; skipNumber?: (phone: string) => boolean; fetchImpl?: typeof fetch },
): Promise<"sent" | "failed" | "skipped" | null> {
  const { data, error } = await db.rpc("not_received_message_data", { p_payment: paymentId });
  if (error) return null;
  const d = ((data ?? []) as NotReceivedData[])[0];
  if (!d?.phone) return null;
  let status: "sent" | "failed" | "skipped" = "sent";
  let detail: string | null = null;
  if (!opts.whatsapp) {
    status = "skipped";
    detail = "WhatsApp isn't set up here";
  } else if (opts.skipNumber?.(d.phone)) {
    status = "skipped";
    detail = "Beta test number";
  } else {
    const { body, urlSuffix } = notReceivedValues(d);
    try {
      await sendTemplate(d.phone, "payment_not_received", body, opts.whatsapp, urlSuffix, opts.fetchImpl);
    } catch (e) {
      status = "failed";
      detail = e instanceof WhatsAppSendError ? e.message.slice(0, 300) : "Could not reach WhatsApp";
    }
  }
  await db.rpc("log_message", {
    p_template: "payment_not_received", p_player: d.player_id, p_team: d.team_id,
    p_amount_paise: Number(d.amount_paise), p_status: status, p_detail: detail,
  });
  return status;
}
