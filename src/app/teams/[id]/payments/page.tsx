import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, EmptyState, HeroAmount, HeroCard, HeroHeader, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, collectorOf, getMe, getNotReceivedCounts, getRoster, getTeam, getTeamDues, getTeamPayments, upiForPayment } from "@/lib/data";
import { paymentMethodLabel } from "@/lib/upi";
import { confirmPayment, recordHandover, recordPayment, restorePayment, settleWriteOff } from "@/lib/actions/payments";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime, todayIST } from "@/lib/format";
import { RejectControl } from "./RejectControl";
import { PayBackList } from "../PayBackList";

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
  const owing = others.filter((d) => d.net_paise > 0 && d.held_paise === 0).sort((a, b) => b.net_paise - a.net_paise);
  const owed = others.filter((d) => d.net_paise < 0 && d.held_paise === 0);
  // "Who paid?" for cash: players owing first, then the rest of the current squad.
  // People who left (or deleted their account) appear only while they still owe.
  const cashFrom = [
    ...owing,
    ...others.filter((d) => d.member_status === "active" && !owing.includes(d)).sort((a, b) => a.full_name.localeCompare(b.full_name)),
  ];
  const holding = collectorRow?.net_paise ?? 0;
  // People other than the collector still holding team money (e.g. a former treasurer).
  // They pass on only what they hold beyond what the team owes them (the rest is theirs to keep).
  const holders = dues
    .filter((d) => d.player_id !== collector && d.held_paise > 0 && d.net_paise > 0)
    .map((d) => ({ ...d, passOn: Math.min(d.held_paise, d.net_paise) }));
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
      <HeroHeader back={`/teams/${id}`} eyebrow={team.name} title="Payments" />
      <main className={ui.pageHero}>
        <HeroCard>
          <p className="label-mono text-muted">{pending.length > 0 ? `To check · ${pending.length} payment${pending.length === 1 ? "" : "s"}` : "Nothing to check"}</p>
          <p className="mt-3 text-[2.6rem]"><HeroAmount paise={pending.reduce((t, p) => t + p.amount_paise, 0)} decimals={false} /></p>
          <div className="obs-rule my-4" />
          <div className="flex items-start justify-between gap-3 text-sm">
            <span className="text-muted">{collector === me ? "You're" : `${collectorName} is`} holding</span>
            <span className="numerals font-semibold">{formatRupees(Math.max(0, holding))}</span>
          </div>
          <p className="mt-1.5 text-[13px] text-muted">
            {holding > 0
              ? owed.length > 0
                ? "Use it to pay back players who paid upfront, below."
                : "Team money, kept for the next match's costs."
              : holding < 0
                ? `The team still owes ${collector === me ? "you" : collectorName.split(" ")[0]} ${formatRupees(-holding)}. It's covered as players pay.`
                : "All square."}
          </p>
        </HeroCard>
        <p className={`${ui.hint} mt-4`}>Approve what players say they&apos;ve paid, and record cash or refunds.</p>
        {adminOnly && (
          <p className="mt-3 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            You&apos;re viewing as admin. You can mark payments not received, reverse them, or undo either; approving and recording stay with the captain and treasurer.
          </p>
        )}

        <SectionTitle action={pending.length > 1 && <span className="label-mono text-muted">Swipe for the next</span>}>
          In Review {pending.length > 0 && <span className="numerals ml-1 text-owe">{pending.length}</span>}
          <Tip id="inReview" label="In Review" />
        </SectionTitle>
        {pending.length === 0 ? (
          <EmptyState title="Nothing in review">When a player submits a payment, it shows up here for you to check.</EmptyState>
        ) : (
          // One payment at a time: big cards side by side, swiped like a deck. All of them stay on the page.
          <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" aria-label="Payments to check">
            {pending.map((p, i) => (
              <li key={p.id} className={`${ui.card} w-[88%] shrink-0 snap-center p-4 ${pending.length === 1 ? "w-full" : ""}`}>
                <div className="flex items-center gap-3">
                  <Avatar name={name.get(p.player_id) ?? "?"} src={photo.get(p.player_id)} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{name.get(p.player_id) ?? "Former player"}</p>
                    <p className="text-xs text-muted">Paid {shortDateTime(p.paid_at)}</p>
                  </div>
                  {pending.length > 1 && <span className="label-mono text-muted">{i + 1} of {pending.length}</span>}
                </div>
                <div className="mt-3 rounded-2xl bg-wash p-3.5">
                  <p className="label-mono text-muted">Look for this in your bank</p>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <HeroAmount paise={p.amount_paise} decimals={false} className="text-[2.2rem]" />
                    <span className="text-right text-[13px] leading-snug">
                      <b className="block font-semibold">{paymentMethodLabel(p)}</b>
                      {p.utr && <span className="label-mono block normal-case tracking-wider text-muted">UTR {p.utr}</span>}
                    </span>
                  </div>
                </div>
                {(notReceived.get(p.player_id) ?? 0) > 0 && (
                  <p className="mt-2 text-xs font-semibold text-owe">
                    {notReceived.get(p.player_id)} earlier payment{notReceived.get(p.player_id) === 1 ? "" : "s"} not received
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!adminOnly && (
                    <ActionForm action={confirmPayment} className="contents">
                      <input type="hidden" name="team" value={id} />
                      <input type="hidden" name="payment" value={p.id} />
                      <SubmitButton className={`${ui.buttonSmallPrimary} min-h-11 flex-1`} pending="…">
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
        {holders.length > 0 && (
          <>
            <SectionTitle>Team money held by others</SectionTitle>
            <div id="handover" className="scroll-mt-20 space-y-2.5">
              <p className={ui.hint}>
                Money a former treasurer (or anyone else) collected stays with them until they hand it over or pay players back.
                When you receive it, record it here.
              </p>
              {holders.map((h) => (
                <div key={h.player_id} className={`${ui.card} p-4`}>
                  <div className="flex items-center gap-3">
                    <Avatar name={h.full_name} src={photo.get(h.player_id)} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{h.full_name}</p>
                      <p className="text-xs text-muted">{h.passOn < h.held_paise ? `Holds ${formatRupees(h.held_paise)}; keeps ${formatRupees(h.held_paise - h.passOn)} the team owes them` : "Holding team money to pass on"}</p>
                    </div>
                    <span className="numerals text-xl font-bold">{formatRupees(h.passOn)}</span>
                  </div>
                  <ActionForm action={recordHandover} className="mt-3 flex flex-wrap gap-2 pl-[50px]" floating
                    success={`Recorded: you received ${formatRupees(h.passOn)} from ${h.full_name.split(" ")[0]}.`}>
                    <input type="hidden" name="team" value={id} />
                    <input type="hidden" name="from" value={h.player_id} />
                    <input type="hidden" name="amount" value={(h.passOn / 100).toFixed(2)} />
                    <SubmitButton name="method" value="upi" className={ui.buttonSmallPrimary} pending="Saving…">
                      Received {formatRupees(h.passOn)} by UPI
                    </SubmitButton>
                    <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="Saving…">
                      Received in cash
                    </SubmitButton>
                  </ActionForm>
                  <details className="mt-2 pl-[50px]">
                    <summary className="cursor-pointer text-xs font-semibold text-muted">Received only part of it?</summary>
                    <ActionForm action={recordHandover} className="mt-2 flex flex-wrap gap-2" floating success="Recorded.">
                      <input type="hidden" name="team" value={id} />
                      <input type="hidden" name="from" value={h.player_id} />
                      <input name="amount" inputMode="decimal" placeholder="₹" required aria-label="Amount received"
                        className="w-28 rounded-xl border border-line bg-card px-3 py-1.5 text-sm outline-none focus:border-ink focus:ring-4 focus:ring-ink/10" />
                      <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="…">By UPI</SubmitButton>
                      <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="…">In cash</SubmitButton>
                    </ActionForm>
                  </details>
                </div>
              ))}
            </div>
          </>
        )}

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
              <PayBackList teamId={id} teamName={team.name} holdingHint={collector === me}
                owed={owed.map((d) => ({ player_id: d.player_id, full_name: d.full_name, avatar_url: photo.get(d.player_id) ?? null, owed_paise: -d.net_paise }))}
                upi={Object.fromEntries(payBack.map((d) => [d.player_id, d.upi]))} />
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
                      {whoLabel(d)}, team owes {formatRupees(-d.net_paise)}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input name="amount" inputMode="decimal" placeholder="₹" className={`${ui.input} min-w-0`} required aria-label="Amount" />
                  <select name="method" className={`${ui.input} min-w-0`} aria-label="Method" defaultValue="upi">
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <label className="block">
                  <span className={ui.label}>Date</span>
                  <input name="date" type="date" defaultValue={todayIST()} max={todayIST()} className={ui.input} required aria-label="Date" />
                </label>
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
            {cashFrom.map((d) => (
              <option key={d.player_id} value={d.player_id}>
                {whoLabel(d)}{owing.includes(d) ? `, owes ${formatRupees(d.net_paise)}` : ""}
              </option>
            ))}
          </select>
          <input name="amount" inputMode="decimal" placeholder="Amount, ₹" className={ui.input} required aria-label="Amount" />
          <label className="block">
            <span className={ui.label}>Date received</span>
            <input name="date" type="date" defaultValue={todayIST()} max={todayIST()} className={ui.input} required aria-label="Date received" />
          </label>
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
                    {p.status === "rejected"
                      ? <Chip tone={p.method === "write_off" ? "green" : "red"}>{p.method === "write_off" ? "Paid later" : p.not_received ? "Not received" : "Reversed"}</Chip>
                      : p.method === "write_off"
                        ? <Chip tone={p.write_off_kind === "forgive" ? "neutral" : "gold"}>{p.write_off_kind === "forgive" ? "Forgiven" : "Given up"}</Chip>
                        : <Chip tone="green">Paid</Chip>}
                  </div>
                </div>
                {p.status === "confirmed" && p.method !== "write_off" && (
                  <div className="mt-2">
                    <RejectControl teamId={id} paymentId={p.id} label="Reverse" small askWhy={p.claimed_by_player && p.direction === "in"} />
                  </div>
                )}
                {p.status === "confirmed" && p.method === "write_off" && p.write_off_kind === "give_up" && p.direction === "in" && (
                  <ActionForm action={settleWriteOff} className="mt-2 flex flex-wrap items-center gap-2" success="Marked as paid. Any hold on the player is lifted.">
                    <input type="hidden" name="team" value={id} />
                    <input type="hidden" name="payment" value={p.id} />
                    <span className="text-xs text-muted">Paid after all?</span>
                    <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="Saving…">Mark paid by UPI</SubmitButton>
                    <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="Saving…">Mark paid in cash</SubmitButton>
                  </ActionForm>
                )}
                {undoable(p) && p.method !== "write_off" && (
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

/** A name for the payment forms: people who left, or deleted their account, are marked. */
function whoLabel(d: { full_name: string; member_status: "active" | "removed" }) {
  if (d.member_status === "active") return d.full_name;
  return d.full_name === "Former player" ? "Former player (account deleted)" : `${d.full_name} (left the team)`;
}
