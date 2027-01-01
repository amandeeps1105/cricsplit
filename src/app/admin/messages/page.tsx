import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime } from "@/lib/format";
import { adminRunReminders } from "@/lib/actions/admin";
import { failReason } from "@/lib/whatsapp-webhook";
import { AdminPage } from "../frames";
import { Fig, PER_PAGE, Pager, ago, pageOf, withParams } from "../kit";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Messages | Admin" };

interface Row {
  id: number; created_at: string; template: keyof typeof WHAT;
  player_name: string; team_name: string | null; stage: number | null; amount_paise: number | null;
  status: "sent" | "failed" | "skipped"; detail: string | null; delivered_at: string | null; read_at: string | null; total: number;
}
interface Totals { sent: number; delivered: number; read: number; failed: number }

const WHAT = {
  payment_approved: "Payment approved", dues_reminder: "Reminder", team_invite: "Team invite", amount_changed: "Amount changed",
  payment_not_received: "Payment not received", match_due: "Match finalized, QR code",
  payment_recorded: "Payment recorded", money_sent: "Paid back (cash)", money_sent_screenshot: "Paid back (UPI, screenshot)",
  match_owed: "Match finalized, team owes you",
  team_request_approved: "Team request approved", team_request_approved_email: "Team request approved (email)",
  team_request_waitlisted: "Team request: not yet", team_request_waitlisted_email: "Team request: not yet (email)",
  admin_team_request: "New team request, to you", admin_team_request_email: "New team request, to you (email)",
  admin_requests_waiting_email: "Team requests waiting, to you (email)",
  team_request_declined: "Team request declined", team_request_declined_email: "Team request declined (email)",
  account_changed: "Account change notice", account_changed_email: "Account change notice (email)",
} as const;
const STAGE = ["", "day 2", "day 5", "week 2", "week 3", "week 4"];
/** Sent / Delivered / Read (WhatsApp's ticks, section Q) / Failed / Skipped. Emails have no ticks. */
function tick(r: Row) {
  if (r.status === "failed") return { text: "Failed", tone: "red" as const, marks: "" };
  if (r.status === "skipped") return { text: "Skipped", tone: "neutral" as const, marks: "" };
  if (r.template.endsWith("_email")) return { text: "Sent", tone: "green" as const, marks: "" };
  if (r.read_at) return { text: "Read", tone: "green" as const, marks: "✓✓" };
  if (r.delivered_at) return { text: "Delivered", tone: "green" as const, marks: "✓✓" };
  return { text: "Sent", tone: "neutral" as const, marks: "✓" };
}

export default async function AdminMessagesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: p } = await searchParams;
  const page = pageOf(p);
  const supabase = await createClient();
  const [{ data }, { data: totalsData }] = await Promise.all([
    supabase.rpc("admin_messages", { p_limit: PER_PAGE, p_offset: (page - 1) * PER_PAGE }),
    supabase.rpc("admin_message_totals", { p_days: 30 }),
  ]);
  const rows = (data ?? []) as Row[];
  const t = ((totalsData ?? []) as Totals[])[0];
  const totals = t ? { sent: Number(t.sent), delivered: Number(t.delivered), read: Number(t.read), failed: Number(t.failed) } : null;
  const total = Number(rows[0]?.total ?? 0);

  mustAnswer();
  return (
    <AdminPage label="Last 30 days" title="Messages">
      {totals && (
        <section aria-label="Last 30 days" className={`${ui.card} p-[1.125rem]`}><Steady>
          <dl className={`grid gap-2 ${totals.failed > 0 ? "grid-cols-4" : "grid-cols-3"}`} data-testid="message-totals"><Steady>
            <Fig label="Sent" value={totals.sent} />
            <Fig label="Delivered" value={totals.delivered} />
            <Fig label="Read" value={totals.read} />
            {totals.failed > 0 && <Fig label="Failed" value={totals.failed} tone="owe" />}
          </Steady></dl>
          <p className="mt-3 text-sm text-muted">
            WhatsApp only. Delivered includes read. &ldquo;Read&rdquo; shows only for players with read receipts on; messages sent
            before 3 Dec 2026 stay &ldquo;Sent&rdquo;.
          </p>
        </Steady></section>
      )}

      <ActionForm action={adminRunReminders} className="mt-4 space-y-3" success="Done. Any reminders that were due are listed below.">
        <p className="px-2 text-center text-sm text-muted">
          Reminders go out by themselves at about 11 am on cricsplit.com: 2 and 5 days after a match is finalized, then weekly up to
          3 more. Send any that are due right now:
        </p>
        <SubmitButton pending="Sending…">Send due reminders now</SubmitButton>
      </ActionForm>

      {rows.length === 0 ? (
        <div className="mt-5"><EmptyState title="No messages yet">Approvals, invites and reminders sent on WhatsApp show up here.</EmptyState></div>
      ) : (
        <>
          <ul className={`${ui.card} mt-5 divide-y divide-line px-[1.125rem]`} aria-label="WhatsApp messages"><Steady>
            {rows.map((r) => (
              <li key={r.id} className="flex items-start gap-3 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">
                    {WHAT[r.template]}
                    {r.template === "dues_reminder" && r.stage ? `, ${STAGE[r.stage] ?? ""}` : ""}
                    <span className="font-normal text-muted"> to {r.player_name}</span>
                  </p>
                  <p className="break-words text-sm text-muted">
                    {r.template.startsWith("account_changed") ? "Account safety notice" : r.team_name ?? "Team deleted"}
                    {r.amount_paise ? `, ${formatRupees(Number(r.amount_paise))}` : ""}
                    {r.detail ? `. ${r.status === "failed" ? failReason(r.detail) : r.detail}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {(() => {
                    const k = tick(r);
                    const when = r.read_at ?? r.delivered_at;
                    return (
                      <span title={when ? `${k.text} ${shortDateTime(when)}` : undefined}>
                        <Chip tone={k.tone}>{k.marks && <span aria-hidden className="tracking-[-0.2em]">{k.marks}</span>}<span>{k.text}</span></Chip>
                      </span>
                    );
                  })()}
                  <time dateTime={r.created_at} title={shortDateTime(r.created_at)} className="text-[13px] text-muted">{ago(r.created_at)}</time>
                </div>
              </li>
            ))}
          </Steady></ul>
          <Pager total={total} page={page} perPage={PER_PAGE} hrefFor={(n) => withParams("/admin/messages", {}, { page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </AdminPage>
  );
}
