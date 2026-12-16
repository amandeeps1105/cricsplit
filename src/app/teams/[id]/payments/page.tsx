import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, EmptyState, HeroAmount, HeroCard, HeroHeader, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { PlayerName } from "@/components/PlayerCard";
import { createClient } from "@/lib/supabase/server";
import { canManage, collectorOf, getOwedBackByMatch, getMe, getNotReceivedCounts, getReverseUntil, getTakenBackCounts, getRoster, getCreationAccess, getTeam, getTeamDues, getTeamPayments, upiForPayment } from "@/lib/data";
import { paymentMethodLabel } from "@/lib/upi";
import { RecordPaymentForm, RecordRefundForm, type OpenDue } from "./RecordForms";
import { confirmPayment, recordHandover, restorePayment, settleWriteOff } from "@/lib/actions/payments";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime, todayIST } from "@/lib/format";
import { RejectControl } from "./RejectControl";
import { ProofView } from "@/components/ProofView";
import { proofLinks } from "@/lib/server/payment-proof";
import { PROOF_TEXT, proofStatus } from "@shared/proof";
import { PayBackList } from "../PayBackList";
import { forMatchesText, owedForText, owedParts } from "@shared/dues-by-match";
import { REPORT_STATUS, reasonLabel, type ReportStatus, type ReportTarget } from "@shared/reports";
import { paidWhen, REVERSE_LOCKED_NOTE, reversible, takenBackText, teamPaymentsView, undoable as canUndo, whoLabel } from "@shared/payments";
import { ShowMore } from "@/components/ShowMore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments" };

interface TeamDispute {
  id: string; target_kind: ReportTarget; reason: string; note: string | null; status: ReportStatus; resolution: string | null;
  created_at: string; closed_at: string | null; reporter_name: string; label: string | null;
}

export default async function PaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [team, me] = await Promise.all([getTeam(supabase, id), getMe(supabase)]);
  if (!team) notFound();
  const manager = canManage(team, me);
  // The admin (also when he's this team's captain) can reverse payments of any age.
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!manager && !isAdmin) redirect(`/teams/${id}/pay`);
  // The admin can reverse or undo payments in any team, but not approve or record them.
  const adminOnly = !manager;

  const [roster, payments, dues, notReceived, takenBack, paidForRes, reverseUntil, access, disputesRes] = await Promise.all([
    getRoster(supabase, id), getTeamPayments(supabase, id, 300), getTeamDues(supabase, id), getNotReceivedCounts(supabase, id),
    getTakenBackCounts(supabase, id),
    // History: which match(es) each payment was for (11 Dec 2026).
    supabase.rpc("team_payment_matches", { p_team: id }),
    getReverseUntil(supabase, id), getCreationAccess(supabase),
    // Money disputes players raised with CricSplit (3b): the captain and treasurer see them, CricSplit decides.
    manager ? supabase.rpc("team_disputes", { p_team: id }) : Promise.resolve({ data: [] }),
  ]);
  const disputes = (disputesRes.data ?? []) as TeamDispute[];
  const paidFor = new Map(((paidForRes.data ?? []) as { payment_id: string; matches: { opponent: string | null; match_date: string }[] }[])
    .map((r) => [r.payment_id, r.matches]));
  const name = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const photo = new Map(roster.map((r) => [r.player_id, r.avatar_url]));
  const pending = payments.filter((p) => p.status === "claimed");
  const history = payments.filter((p) => p.status !== "claimed");
  const collector = collectorOf(team);
  // Who owes, who's owed, who holds team money (shared with the app).
  const { holding, owing, owed, cashFrom, holders } = teamPaymentsView(dues, collector);
  // Who can be recorded as paying: everyone with advance payments on, else only players who owe.
  // Money In Review per player (owner, 15 Dec 2026): it counts as paid for "Record a payment", the same way
  // the database's advance check counts it, so a player whose whole due is In Review isn't offered for recording.
  const inReviewBy = new Map<string, { paise: number; first: string }>();
  for (const p of pending) {
    if (p.direction !== "in") continue;
    const cur = inReviewBy.get(p.player_id);
    inReviewBy.set(p.player_id, { paise: (cur?.paise ?? 0) + p.amount_paise, first: cur?.first ?? p.id });
  }
  const leftToPay = (d: { player_id: string; net_paise: number }) => d.net_paise - (inReviewBy.get(d.player_id)?.paise ?? 0);
  // Players who owe, but have already sent all of it for review: approve that instead of recording it again.
  const waitingReview = cashFrom.filter((d) => d.net_paise > 0 && inReviewBy.has(d.player_id) && leftToPay(d) <= 0);
  const recordFrom = access.advanceOpen ? cashFrom : cashFrom.filter((d) => leftToPay(d) > 0);
  const collectorName = name.get(collector) ?? "The treasurer";
  // Real UPI IDs of players the team owes, only for the collector, only inside "Pay back" links.
  const payBack =
    collector === me
      ? await Promise.all(owed.map(async (d) => ({ ...d, upi: await upiForPayment(supabase, id, d.player_id) })))
      : [];
  // Section T3: what each player still owes per match, for "For which match?".
  // Which match(es) each pay-back is for (11 Dec 2026).
  const owedBack = manager ? await getOwedBackByMatch(supabase, id) : [];
  const openDues = manager
    ? (((await supabase.rpc("team_open_dues", { p_team: id })).data ?? []) as OpenDue[])
        .map((d) => ({ ...d, amt: Number(d.amt), left_paise: Number(d.left_paise), review_paise: Number(d.review_paise) }))
    : [];
  // Section T: 5-minute links to the screenshots (captain and treasurer only; the database checks).
  const proofs = manager
    ? await proofLinks(supabase, payments.filter((p) => proofStatus(p) === "kept").map((p) => p.id))
    : new Map<string, string>();
  const now = Date.now();
  const undoable = (p: { status: string; rejected_at: string | null; reject_kind?: string | null }) => canUndo(p, now);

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
              <li key={p.id} id={`review-${p.id}`} className={`${ui.card} w-[88%] shrink-0 scroll-mt-20 snap-center p-4 ${pending.length === 1 ? "w-full" : ""}`}>
                <div className="flex items-center gap-3">
                  <Avatar name={name.get(p.player_id) ?? "?"} src={photo.get(p.player_id)} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {name.get(p.player_id)
                        ? <PlayerName teamId={id} playerId={p.player_id} name={name.get(p.player_id)!} className="font-semibold" />
                        : "Former player"}
                    </p>
                    <p className="text-xs text-muted">Paid {paidWhen(p.paid_at)}</p>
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
                      {p.pay_ref && <span className="label-mono block normal-case tracking-wider text-muted" data-testid="pay-ref">Note {p.pay_ref}</span>}
                    </span>
                  </div>
                </div>
                {p.method === "upi" && (
                  <div className="mt-2 flex items-center gap-3" data-testid="proof-row">
                    {proofs.get(p.id) ? (
                      <>
                        <ProofView url={proofs.get(p.id)} label={`Payment screenshot from ${name.get(p.player_id) ?? "the player"}`} />
                        <span className="text-sm">
                          <b className="block font-semibold">Payment screenshot</b>
                          <span className="text-xs text-muted">Tap to open{p.proof_changes ? `. ${PROOF_TEXT.changed}` : ""}</span>
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-muted" data-testid="no-proof">{PROOF_TEXT.none}</span>
                    )}
                  </div>
                )}
                {(notReceived.get(p.player_id) ?? 0) > 0 && (
                  <p className="mt-2 text-xs font-semibold text-owe">
                    {notReceived.get(p.player_id)} earlier payment{notReceived.get(p.player_id) === 1 ? "" : "s"} not received
                  </p>
                )}
                {(takenBack.get(p.player_id) ?? 0) > 0 && (
                  <p className="mt-1 text-xs text-muted" data-testid="taken-back-count">
                    {takenBackText(takenBack.get(p.player_id) ?? 0)}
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
                {/* Owner, 15 Dec 2026: he picked UPI but handed over cash (or the other way round).
                    Approve it as what really happened; amount and payment time stay the same. */}
                {!adminOnly && (p.method === "upi" || p.method === "cash") && (
                  <details className="mt-2 text-sm" data-testid="approve-other-way">
                    <summary className="cursor-pointer text-xs font-semibold text-muted">
                      Paid {p.method === "upi" ? "in cash" : "by UPI"} instead?
                    </summary>
                    <p className={`${ui.hint} mt-1.5`}>
                      {name.get(p.player_id)?.split(" ")[0] ?? "The player"} said {paymentMethodLabel(p)}. If you got the money{" "}
                      {p.method === "upi" ? "in cash" : "by UPI"}, approve it that way so the history is right. The amount and
                      payment time stay the same.
                    </p>
                    <ActionForm action={confirmPayment} className="mt-2 block">
                      <input type="hidden" name="team" value={id} />
                      <input type="hidden" name="payment" value={p.id} />
                      <input type="hidden" name="method" value={p.method === "upi" ? "cash" : "upi"} />
                      <SubmitButton className={`${ui.buttonSmall} min-h-11 w-full`} pending="…">
                        Approve as {p.method === "upi" ? "cash" : "UPI"}
                      </SubmitButton>
                    </ActionForm>
                  </details>
                )}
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
              <PayBackList teamId={id} teamName={team.name} holdingHint={collector === me} holdingPaise={holding}
                owed={owed.map((d) => ({ player_id: d.player_id, full_name: d.full_name, avatar_url: photo.get(d.player_id) ?? null, owed_paise: -d.net_paise,
                  for_text: owedForText(owedParts(owedBack, d.player_id)) }))}
                upi={Object.fromEntries(payBack.map((d) => [d.player_id, d.upi]))} />
            </div>

            <details className={`${ui.card} mt-2.5 p-4`}>
              <summary className="cursor-pointer text-sm font-semibold text-muted">Paid a different amount, or on another day?</summary>
              <RecordRefundForm teamId={id} today={todayIST()}
                players={owed.map((d) => ({ id: d.player_id, name: d.full_name, label: `${whoLabel(d)}, team owes ${formatRupees(-d.net_paise)}` }))} />
            </details>
          </>
        )}

        <SectionTitle>Record a payment</SectionTitle>
        {/* Owner, 13 Dec 2026: with "Players can pay in advance" off, only players who owe are listed,
            and with nobody owing the form gives way to a note (the database refuses the rest anyway). */}
        {waitingReview.length > 0 && (
          <ul className={`${ui.card} mb-2.5 divide-y divide-line`} aria-label="Already In Review" data-testid="record-in-review">
            {waitingReview.map((d) => (
              <li key={d.player_id} className="flex items-center gap-3 p-3.5">
                <Avatar name={d.full_name} src={photo.get(d.player_id)} size={34} />
                <span className="min-w-0 flex-1 text-sm">
                  <b className="block truncate font-semibold">{d.full_name}</b>
                  <span className="text-xs text-muted">{formatRupees(inReviewBy.get(d.player_id)!.paise)} In Review. Paid you another way? You can approve it as that.</span>
                </span>
                <a href={`#review-${inReviewBy.get(d.player_id)!.first}`} className={`${ui.buttonSmall} min-h-11 shrink-0`}>Approve it instead</a>
              </li>
            ))}
          </ul>
        )}
        {!access.advanceOpen && recordFrom.length === 0 ? (
          waitingReview.length > 0 ? null : (
          <div className={`${ui.card} p-5 text-sm text-muted`} data-testid="record-none">
            <p className="font-semibold text-ink">Nobody owes the team anything right now.</p>
            <p className="mt-1">You can record a payment once a match is finalized and someone owes.</p>
          </div>
          )
        ) : (
        /* Section T2: optional screenshot for UPI, and "Check before you record" before it saves. */
        <RecordPaymentForm teamId={id} today={todayIST()} dues={openDues}
          players={recordFrom.map((d) => ({ id: d.player_id, name: d.full_name,
            label: `${whoLabel(d)}${!owing.includes(d) ? ""
              : inReviewBy.has(d.player_id) && leftToPay(d) > 0
                ? `, owes ${formatRupees(leftToPay(d))} more (${formatRupees(inReviewBy.get(d.player_id)!.paise)} In Review)`
                : `, owes ${formatRupees(d.net_paise)}`}` }))}
          inReview={pending.reduce<Record<string, number[]>>((acc, p) => {
            if (p.direction === "in") (acc[p.player_id] ??= []).push(p.amount_paise);
            return acc;
          }, {})} />
        )}


        </>)}

        {disputes.length > 0 && (
          <>
            <SectionTitle>Disputes</SectionTitle>
            <ul className={`${ui.card} divide-y divide-line`} aria-label="Disputes">
              {disputes.map((d) => (
                <li key={d.id} className="space-y-1 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{d.reporter_name}: {reasonLabel(d.target_kind, d.reason)}</p>
                    <Chip tone={REPORT_STATUS[d.status].tone}>{REPORT_STATUS[d.status].label}</Chip>
                  </div>
                  <p className="text-sm text-muted">{d.label}. Raised {shortDateTime(d.created_at)}.</p>
                  {d.note && <p className="text-sm">&ldquo;{d.note}&rdquo;</p>}
                  {d.resolution && <p className="text-sm"><span className="font-semibold">CricSplit:</span> {d.resolution}</p>}
                </li>
              ))}
            </ul>
            <p className={`${ui.hint} mt-2`}>
              CricSplit looks into each dispute and decides; nothing changes by itself. If an amount needs fixing, fix it with an adjustment.
            </p>
          </>
        )}

        <SectionTitle>History</SectionTitle>
        {history.length === 0 ? (
          <EmptyState title="No payments yet" />
        ) : (
          // 10 at a time (owner, 11 Dec 2026).
          <ShowMore className={`${ui.card} divide-y divide-line`} items={history.map((p) => (
              <li key={p.id} className="px-4 py-3" data-testid="history-item">
                <div className={`flex items-center gap-3 ${p.status === "rejected" ? "opacity-60" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {/* Tap the name for the player card (owner, 13 Dec 2026); a former player stays plain text. */}
                      {name.get(p.player_id)
                        ? <PlayerName teamId={id} playerId={p.player_id} name={name.get(p.player_id)!} className="font-semibold" />
                        : "Former player"}
                      {p.direction === "out" && <span className="font-normal text-muted"> (paid back)</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {paymentMethodLabel(p)}, {paidWhen(p.paid_at)}
                      {p.utr ? `, UTR ${p.utr}` : ""}
                      {p.pay_ref ? `, ref ${p.pay_ref}` : ""}
                      {p.note ? `. ${p.note}` : ""}
                      {p.rejected_reason ? `. ${p.rejected_reason}` : ""}
                    </p>
                    {forMatchesText(paidFor.get(p.id) ?? []) && (
                      <p className="text-xs font-semibold text-ink" data-testid="history-for">{forMatchesText(paidFor.get(p.id) ?? [])}</p>
                    )}
                    {proofs.get(p.id) ? (
                      <ProofView url={proofs.get(p.id)} variant="link" />
                    ) : proofStatus(p) === "deleted" ? (
                      <p className="text-xs text-faint">{PROOF_TEXT.deleted}</p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <p className={`numerals text-lg font-bold ${p.status === "rejected" ? "line-through" : ""}`}>
                      {p.direction === "out" ? "−" : ""}
                      {formatRupees(p.amount_paise)}
                    </p>
                    {p.status === "rejected"
                      ? <Chip tone={p.method === "write_off" ? "green" : p.reject_kind === "withdrawn" ? "neutral" : "red"}>{p.method === "write_off" ? "Paid later" : p.reject_kind === "withdrawn" ? "Taken back" : p.not_received ? "Not received" : "Reversed"}</Chip>
                      : p.method === "write_off"
                        ? <Chip tone={p.write_off_kind === "forgive" ? "neutral" : "gold"}>{p.write_off_kind === "forgive" ? "Forgiven" : "Given up"}</Chip>
                        : <Chip tone="green">Paid</Chip>}
                  </div>
                </div>
                {/* Reverse (owner, 11 Dec 2026): only while the admin switch "Captains can reverse payments" is on
                    (off by default; Pro later), and always for the admin. The database enforces the switch. Undo
                    below still works for anything reversed before. */}
                {p.status === "confirmed" && p.method !== "write_off" && (isAdmin === true || access.reverseOpen) && (
                  reversible(p, reverseUntil.get(p.id), now, isAdmin === true) ? (
                    <div className="mt-2">
                      <RejectControl teamId={id} paymentId={p.id} label="Reverse" small askWhy={p.claimed_by_player && p.direction === "in"} />
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted" data-testid="reverse-locked">{REVERSE_LOCKED_NOTE}</p>
                  )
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
            ))} />
        )}
      </main>
    </>
  );
}


