import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, EmptyState, SectionTitle, TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, collectorOf, getMe, getNotReceivedCounts, getRoster, getTeam, getTeamDues, getTeamPayments, upiForPayment } from "@/lib/data";
import { paymentMethodLabel, upiLink } from "@/lib/upi";
import { confirmPayment, recordPayment, restorePayment } from "@/lib/actions/payments";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime, todayIST } from "@/lib/format";
import { RejectControl } from "./RejectControl";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [team, me] = await Promise.all([getTeam(supabase, id), getMe(supabase)]);
  if (!team) notFound();
  const manager = canManage(team, me);
  const { data: isAdmin } = manager ? { data: false } : await supabase.rpc("is_admin");
  if (!manager && !isAdmin) redirect(`/teams/${id}/pay`);
  // The admin can reverse or undo payments in any team, but not approve or record them.
  const adminOnly = !manager;

  const [roster, payments, dues, notReceived] = await Promise.all([
    getRoster(supabase, id), getTeamPayments(supabase, id, 80), getTeamDues(supabase, id), getNotReceivedCounts(supabase, id),
  ]);
  const name = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const photo = new Map(roster.map((r) => [r.player_id, r.avatar_url]));
  const pending = payments.filter((p) => p.status === "claimed");
  const history = payments.filter((p) => p.status !== "claimed");
  const collector = collectorOf(team);
  const collectorRow = dues.find((d) => d.player_id === collector);
  const others = dues.filter((d) => d.player_id !== collector);
  const owing = others.filter((d) => d.net_paise > 0).sort((a, b) => b.net_paise - a.net_paise);
  const owed = others.filter((d) => d.net_paise < 0);
  const holding = collectorRow?.net_paise ?? 0;
  const collectorName = name.get(collector) ?? "The treasurer";
  // Real UPI IDs of players the team owes, only for the collector, only inside "Pay back" links.
  const payBack =
    collector === me
      ? await Promise.all(owed.map(async (d) => ({ ...d, upi: await upiForPayment(supabase, id, d.player_id) })))
      : [];
  const undoable = (p: { status: string; rejected_at: string | null }) =>
    p.status === "rejected" && !!p.rejected_at && Date.now() - new Date(p.rejected_at).getTime() < 7 * 24 * 3600 * 1000;

  return (
    <>
      <TopBar back={`/teams/${id}`} title="Payments" />
      <main className={ui.page}>
        <h1 className={ui.h1}>Payments</h1>
        <p className={`${ui.hint} mt-1.5`}>Approve what players say they've paid, and record cash or refunds.</p>
        {adminOnly && (
          <p className="mt-3 rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            You&apos;re viewing as admin. You can mark payments not received, reverse them, or undo either; approving and recording stay with the captain and treasurer.
          </p>
        )}

        <div className={`${ui.card} mt-5 flex items-center justify-between gap-3 p-4`}>
          <div>
            <p className="text-sm text-muted">{collector === me ? "You're" : `${collectorName} is`} holding</p>
            <p className="numerals text-2xl font-extrabold">{formatRupees(Math.max(0, holding))}</p>
          </div>
          <p className="max-w-[60%] text-right text-sm text-muted">
            {holding > 0
              ? owed.length > 0
                ? "Use it to pay back players who paid upfront, below."
                : "Team money, kept for the next match's costs."
              : holding < 0
                ? `The team still owes ${collector === me ? "you" : collectorName.split(" ")[0]} ${formatRupees(-holding)}. It's covered as players pay.`
                : "All square."}
          </p>
        </div>

        <SectionTitle>
          In Review {pending.length > 0 && <span className="numerals ml-1 text-owe">{pending.length}</span>}
        </SectionTitle>
        {pending.length === 0 ? (
          <EmptyState title="Nothing in review">When a player submits a payment, it shows up here for you to check.</EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line`}>
            {pending.map((p) => (
              <li key={p.id} className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar name={name.get(p.player_id) ?? "?"} src={photo.get(p.player_id)} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{name.get(p.player_id) ?? "Former player"}</p>
                    <p className="text-xs text-muted">
                      {paymentMethodLabel(p)}, paid {shortDateTime(p.paid_at)}
                    </p>
                    {p.utr && <p className="numerals text-sm font-semibold tracking-wider">UTR {p.utr}</p>}
                    {(notReceived.get(p.player_id) ?? 0) > 0 && (
                      <p className="mt-0.5 text-xs font-semibold text-owe">
                        {notReceived.get(p.player_id)} earlier payment{notReceived.get(p.player_id) === 1 ? "" : "s"} not received
                      </p>
                    )}
                  </div>
                  <span className="numerals text-xl font-bold">{formatRupees(p.amount_paise)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 pl-[50px]">
                  {!adminOnly && (
                    <ActionForm action={confirmPayment} className="contents">
                      <input type="hidden" name="team" value={id} />
                      <input type="hidden" name="payment" value={p.id} />
                      <SubmitButton className={ui.buttonSmallPrimary} pending="…">
                        Approve
                      </SubmitButton>
                    </ActionForm>
                  )}
                  <RejectControl teamId={id} paymentId={p.id} label="Not received" />
                </div>
              </li>
            ))}
          </ul>
        )}

        {!adminOnly && (<>
        {owed.length > 0 && (
          <>
            <SectionTitle>Pay players back</SectionTitle>
            <div id="pay-back" className="scroll-mt-20 space-y-2.5">
              <p className={ui.hint}>
                The team owes these players for costs they paid upfront. Pay them from the team money
                {collector === me ? " you're holding" : ` ${collectorName.split(" ")[0]} is holding`}, then mark it paid back.
                {holding > 0 && holding < owed.reduce((sum, d) => sum - d.net_paise, 0)
                  ? ` Right now that's ${formatRupees(holding)}, so you may need to pay part now and the rest later.`
                  : ""}
              </p>
              {owed.map((d) => {
                const upi = payBack.find((x) => x.player_id === d.player_id)?.upi;
                const amount = -d.net_paise;
                return (
                  <div key={d.player_id} className={`${ui.card} p-4`}>
                    <div className="flex items-center gap-3">
                      <Avatar name={d.full_name} src={photo.get(d.player_id)} size={38} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{d.full_name}</p>
                        <p className="text-xs text-muted">Team owes them</p>
                      </div>
                      <span className="numerals text-xl font-bold text-pitch">{formatRupees(amount)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 pl-[50px]">
                      {upi && (
                        <a href={upiLink({ upiId: upi, payeeName: d.full_name, amountPaise: amount, note: `CricSplit ${team.name} refund` })}
                          className={ui.buttonSmallPrimary}>
                          1. Pay {formatRupees(amount)} by UPI
                        </a>
                      )}
                      <ActionForm action={recordPayment} className="contents" success={`Recorded: ${formatRupees(amount)} paid back.`}>
                        <input type="hidden" name="team" value={id} />
                        <input type="hidden" name="direction" value="out" />
                        <input type="hidden" name="player" value={d.player_id} />
                        <input type="hidden" name="amount" value={(amount / 100).toFixed(2)} />
                        <input type="hidden" name="date" value={todayIST()} />
                        <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="Saving…">
                          {upi ? "2. " : ""}Mark paid by UPI
                        </SubmitButton>
                        <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="Saving…">
                          Paid in cash
                        </SubmitButton>
                      </ActionForm>
                    </div>
                    {!upi && collector === me && (
                      <p className="mt-2 pl-[50px] text-xs text-muted">{d.full_name.split(" ")[0]} hasn&apos;t added a UPI ID, so pay them directly, then mark it here.</p>
                    )}
                  </div>
                );
              })}
            </div>

            <details className={`${ui.card} mt-2.5 p-4`}>
              <summary className="cursor-pointer text-sm font-semibold text-muted">Paid a different amount, or on another day?</summary>
              <ActionForm action={recordPayment} className="mt-3 space-y-3" success="Refund recorded.">
                <input type="hidden" name="team" value={id} />
                <input type="hidden" name="direction" value="out" />
                <select name="player" className={ui.input} required defaultValue="" aria-label="Player paid back">
                  <option value="" disabled>Who did you pay back?</option>
                  {owed.map((d) => (
                    <option key={d.player_id} value={d.player_id}>
                      {d.full_name}, team owes {formatRupees(-d.net_paise)}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-3">
                  <input name="amount" inputMode="decimal" placeholder="₹" className={ui.input} required aria-label="Amount" />
                  <select name="method" className={ui.input} aria-label="Method" defaultValue="upi">
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                  </select>
                  <input name="date" type="date" defaultValue={todayIST()} max={todayIST()} className={ui.input} required aria-label="Date" />
                </div>
                <SubmitButton pending="Saving…">Record refund</SubmitButton>
              </ActionForm>
            </details>
          </>
        )}

        <SectionTitle>Record a cash payment</SectionTitle>
        <ActionForm action={recordPayment} className={`${ui.card} space-y-3 p-4`} success="Payment recorded.">
          <input type="hidden" name="team" value={id} />
          <input type="hidden" name="direction" value="in" />
          <input type="hidden" name="method" value="cash" />
          <select name="player" className={ui.input} required defaultValue="" aria-label="Player">
            <option value="" disabled>Who paid?</option>
            {owing.map((d) => (
              <option key={d.player_id} value={d.player_id}>
                {d.full_name}, owes {formatRupees(d.net_paise)}
              </option>
            ))}
            {roster.filter((r) => !owing.some((d) => d.player_id === r.player_id)).map((r) => (
              <option key={r.player_id} value={r.player_id}>{r.full_name}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input name="amount" inputMode="decimal" placeholder="Amount, ₹" className={ui.input} required aria-label="Amount" />
            <input name="date" type="date" defaultValue={todayIST()} max={todayIST()} className={ui.input} required aria-label="Date received" />
          </div>
          <SubmitButton pending="Saving…">Record cash</SubmitButton>
        </ActionForm>


        </>)}

        <SectionTitle>History</SectionTitle>
        {history.length === 0 ? (
          <EmptyState title="No payments yet" />
        ) : (
          <ul className={`${ui.card} divide-y divide-line`}>
            {history.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <div className={`flex items-center gap-3 ${p.status === "rejected" ? "opacity-60" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {name.get(p.player_id) ?? "Former player"}
                      {p.direction === "out" && <span className="font-normal text-muted"> (paid back)</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {paymentMethodLabel(p)}, {shortDateTime(p.paid_at)}
                      {p.utr ? `, UTR ${p.utr}` : ""}
                      {p.note ? `. ${p.note}` : ""}
                      {p.rejected_reason ? `. ${p.rejected_reason}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`numerals text-lg font-bold ${p.status === "rejected" ? "line-through" : ""}`}>
                      {p.direction === "out" ? "−" : ""}
                      {formatRupees(p.amount_paise)}
                    </p>
                    {p.status === "rejected" ? <Chip tone="red">{p.not_received ? "Not received" : "Reversed"}</Chip> : <Chip tone="green">Paid</Chip>}
                  </div>
                </div>
                {p.status === "confirmed" && p.method !== "write_off" && (
                  <div className="mt-2">
                    <RejectControl teamId={id} paymentId={p.id} label="Reverse" small askWhy={p.claimed_by_player && p.direction === "in"} />
                  </div>
                )}
                {undoable(p) && (
                  <ActionForm action={restorePayment} className="mt-2" success="Done. It's back to Paid.">
                    <input type="hidden" name="team" value={id} />
                    <input type="hidden" name="payment" value={p.id} />
                    <ConfirmSubmit
                      label={p.not_received ? "Undo: money did arrive" : "Undo reversal"}
                      confirmLabel="Undo"
                      question="Back to Paid at the original time?"
                      confirmClassName={ui.buttonSmallPrimary}
                    />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
