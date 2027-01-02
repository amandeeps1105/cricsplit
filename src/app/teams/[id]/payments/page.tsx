import type { Metadata } from "next";
import { Tip } from "@/components/Tip";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, EmptyState, SectionTitle } from "@/components/kit";
import { Fold } from "@/components/Fold";
import { Ground, GroundSheet } from "@/components/Ground";
import { COLUMN, GroundHead, PHOTO_LINE, PhotoAmount } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { CalendarIcon } from "@/components/icons";
import { PageMain, Steady } from "@/components/Steady";
import { Tabs } from "@/components/Tabs";
import { Ticket } from "@/components/Ticket";
import { ui } from "@/components/ui";
import { PlayerName } from "@/components/PlayerCard";
import { createClient } from "@/lib/supabase/server";
import { canManage, collectorOf, getOwedBackByMatch, getMe, getNotReceivedCounts, getReverseUntil, getTakenBackCounts, getRoster, getCreationAccess, getTeam, getTeamDues, getTeamPayments, upiForPayment } from "@/lib/data";
import { paymentMethodLabel, recordedApp } from "@/lib/upi";
import { RecordPaymentForm, RecordRefundForm, type OpenDue } from "./RecordForms";
import { recordHandover, restorePayment, settleWriteOff } from "@/lib/actions/payments";
import { formatRupees } from "@/lib/money/split";
import { todayIST } from "@/lib/format";
import { ReportSteps } from "@/components/ReportSteps";
import { RejectControl } from "./RejectControl";
import { ReviewActions } from "./ReviewActions";
import { ProofView } from "@/components/ProofView";
import { proofLinks } from "@/lib/server/payment-proof";
import { type Doubt, doubtText } from "@shared/doubts";
import { PROOF_TEXT, proofStatus } from "@shared/proof";
import { PayBackList } from "../PayBackList";
import { forMatchesText, matchesInReview, owedForText, owedParts, reviewMatchesText } from "@shared/dues-by-match";
import { type ReportMatches, type ReportStatus, type ReportTarget } from "@shared/reports";
import { paidWhen, REVERSE_LOCKED_NOTE, reversible, takenBackText, teamPaymentsView, undoable as canUndo, whoLabel } from "@shared/payments";
import { ShowMore } from "@/components/ShowMore";
import { mustAnswer } from "@/lib/server/answered";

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

  const [roster, payments, dues, notReceived, takenBack, paidForRes, reverseUntil, access, disputesRes, disputeMatchesRes] = await Promise.all([
    getRoster(supabase, id), getTeamPayments(supabase, id, 300), getTeamDues(supabase, id), getNotReceivedCounts(supabase, id),
    getTakenBackCounts(supabase, id),
    // History: which match(es) each payment was for (11 Dec 2026).
    supabase.rpc("team_payment_matches", { p_team: id }),
    getReverseUntil(supabase, id), getCreationAccess(supabase),
    // Money disputes players raised with CricSplit (3b): the captain and treasurer see them, CricSplit decides.
    manager ? supabase.rpc("team_disputes", { p_team: id }) : Promise.resolve({ data: [] }),
    manager ? supabase.rpc("report_matches", { p_team: id }) : Promise.resolve({ data: [] }),
  ]);
  const disputes = (disputesRes.data ?? []) as TeamDispute[];
  const disputeMatches = new Map(((disputeMatchesRes.data ?? []) as ReportMatches[]).map((m) => [m.report_id, m]));
  const paidFor = new Map(((paidForRes.data ?? []) as { payment_id: string; matches: { opponent: string | null; match_date: string }[] }[])
    .map((r) => [r.payment_id, r.matches]));
  const name = new Map(roster.map((r) => [r.player_id, r.full_name]));
  const photo = new Map(roster.map((r) => [r.player_id, r.avatar_url]));
  /** For the player's card: his role and Verified tick. */
  const who = new Map(roster.map((r) => [r.player_id, { role: r.role, verified: r.verified }]));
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
  const reviewFor = matchesInReview(openDues, pending);
  // Section T: 5-minute links to the screenshots (captain and treasurer only; the database checks).
  // And whether a payment to check may be one that was used already (2 Jan 2027).
  const [proofs, doubtsRes] = await Promise.all([
    manager ? proofLinks(supabase, payments.filter((p) => proofStatus(p) === "kept").map((p) => p.id)) : new Map<string, string>(),
    manager && pending.some((p) => p.method === "upi" && p.direction === "in") ? supabase.rpc("review_doubts", { p_team: id }) : { data: [] },
  ]);
  const doubts = (doubtsRes.data ?? []) as (Doubt & { payment_id: string })[];
  const doubtOf = (p: { id: string; player_id: string }) =>
    doubtText(doubts.filter((d) => d.payment_id === p.id), { who: name.get(p.player_id) ?? "the player", recording: false });
  const now = Date.now();
  const undoable = (p: { status: string; rejected_at: string | null; reject_kind?: string | null }) => canUndo(p, now);

  const held0 = Math.max(0, holding);
  // Where the team money stands, in a sentence (top of Pay Back).
  const moneyNote = holding > 0
    ? owed.length > 0 ? "Use it to pay back players who paid upfront." : "Team money, kept for the next match's costs."
    : holding < 0
      ? `The team still owes ${collector === me ? "you" : collectorName.split(" ")[0]} ${formatRupees(-holding)}. It's covered as players pay.`
      : "All square.";

  // Under the payments to check (owner, 25 Dec 2026; it was a tab): the latest 3, then 10 more at a time.
  const historySection = (
    <section id="history" aria-label="History" className="scroll-mt-20">
      <SectionTitle>History</SectionTitle>
        {history.length === 0 ? (
          <EmptyState title="No payments yet">Every payment you approve, record or turn down is kept here.</EmptyState>
        ) : (
          <ShowMore first={3} className={`${ui.card} divide-y divide-line`} items={history.map((p) => (
              <li key={p.id} className="px-[1.125rem] py-3.5" data-testid="history-item">
                <div className={`flex items-start gap-3 ${p.status === "rejected" ? "opacity-60" : ""}`}>
                  <Avatar name={name.get(p.player_id) ?? "?"} src={photo.get(p.player_id)} size={46} />
                  <div className="min-w-0 flex-1"><Steady>
                    <p className="flex min-w-0 flex-wrap font-semibold">
                      {/* Tap the name for the player card (owner, 13 Dec 2026); a former player stays plain text. */}
                      {name.get(p.player_id)
                        ? <PlayerName teamId={id} playerId={p.player_id} {...who.get(p.player_id)} name={name.get(p.player_id)!} className="font-semibold" />
                        : "Former player"}
                      {p.direction === "out" && <span className="whitespace-pre font-normal text-muted"> (paid back)</span>}
                    </p>
                    <p className="break-words text-sm text-muted">
                      {paymentMethodLabel(p)}, {paidWhen(p.paid_at)}
                      {p.utr ? `, UTR ${p.utr}` : ""}
                      {p.pay_ref ? `, ref ${p.pay_ref}` : ""}
                      {recordedApp(p).note ? `. ${recordedApp(p).note}` : ""}
                      {p.rejected_reason ? `. ${p.rejected_reason}` : ""}
                    </p>
                    {forMatchesText(paidFor.get(p.id) ?? []) && (
                      <p className="text-sm font-semibold text-ink" data-testid="history-for">{forMatchesText(paidFor.get(p.id) ?? [])}</p>
                    )}
                    {proofs.get(p.id) ? (
                      <ProofView url={proofs.get(p.id)} variant="link" />
                    ) : proofStatus(p) === "deleted" ? (
                      <p className="text-sm text-faint">{PROOF_TEXT.deleted}</p>
                    ) : null}
                  </Steady></div>
                  <div className="shrink-0 text-right">
                    <p className={`numerals text-lg font-medium ${p.status === "rejected" ? "line-through" : ""}`}>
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
                    <div className="mt-1 pl-[3.625rem]">
                      <RejectControl teamId={id} paymentId={p.id} label="Reverse" small askWhy={p.claimed_by_player && p.direction === "in"} />
                    </div>
                  ) : (
                    <p className="mt-2 pl-[3.625rem] text-sm text-muted" data-testid="reverse-locked">{REVERSE_LOCKED_NOTE}</p>
                  )
                )}
                {p.status === "confirmed" && p.method === "write_off" && p.write_off_kind === "give_up" && p.direction === "in" && (
                  <ActionForm action={settleWriteOff} className="mt-2 flex flex-wrap items-center gap-2 pl-[3.625rem]" success="Marked as paid. Any hold on the player is lifted.">
                    <input type="hidden" name="team" value={id} />
                    <input type="hidden" name="payment" value={p.id} />
                    <span className="text-sm text-muted">Paid after all?</span>
                    <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="Saving…">Mark paid by UPI</SubmitButton>
                    <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="Saving…">Mark paid in cash</SubmitButton>
                  </ActionForm>
                )}
                {undoable(p) && p.method !== "write_off" && (
                  <ActionForm action={restorePayment} className="mt-2 pl-[3.625rem]" success="Done. It's back to Paid.">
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
        {access.reverseOpen && !adminOnly && history.length > 0 && (
          <p className="mt-3 text-center text-[15px] text-muted text-balance">Reverse a payment within 3 weeks if it was a mistake.</p>
        )}
    </section>
  );

  const review = (
    <>
      {pending.length === 0 ? (
        <EmptyState title="Nothing in review">When a player submits a payment, it shows up here for you to check.</EmptyState>
      ) : (
        <>
          {pending.length > 1 && <p className="mb-1 text-center text-[15px] text-muted">{pending.length} payments to check. Swipe for the next one.</p>}
          {/* One payment at a time: tickets side by side, swiped like a deck. All of them stay on the page. */}
          <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 pt-0.5 [scrollbar-width:none] sm:-mx-6 sm:px-6" aria-label="Payments to check"><Steady>
            {pending.map((p, i) => (
              <li key={p.id} id={`review-${p.id}`} className={`shrink-0 scroll-mt-24 snap-center ${pending.length === 1 ? "w-full" : "w-[93%]"}`}>
                {/* Cash has its own line and its own ⓘ: there's no bank to look in (owner, 25 Dec 2026). */}
                <p className="mb-2.5 text-center text-[15px] text-muted text-balance" data-testid="check-line">
                  {p.method !== "cash" ? "Check it arrived, then approve"
                    : collector === me ? "Got the cash in hand? Approve it" : `Has ${collectorName.split(" ")[0]} got the cash? Approve it`}
                  <Tip id={p.method === "cash" ? "cashInReview" : "inReview"} label={p.method === "cash" ? "a cash payment In Review" : "In Review"} />
                </p>
                <Ticket stub={
                  <div className="flex w-full flex-col items-center gap-2.5 text-[13px]" data-testid={p.method === "upi" ? "proof-row" : undefined}><Steady>
                    <b className="break-words text-[15px] font-semibold">{paymentMethodLabel(p)}</b>
                    {p.utr && <span className="text-white/85">UTR <b className="numerals block font-semibold text-white">{p.utr.replace(/(\d{6})(?=\d)/g, "$1 ").split(" ").map((part, k) => <span key={k}>{k > 0 && <wbr />}{part}</span>)}</b></span>}
                    {p.pay_ref && <span className="text-white/85" data-testid="pay-ref">Note <b className="numerals block font-semibold text-white">{p.pay_ref}</b></span>}
                    {p.method === "upi" && (proofs.get(p.id)
                      ? <ProofView url={proofs.get(p.id)} label={`Payment screenshot from ${name.get(p.player_id) ?? "the player"}`} />
                      : <span className="text-white/85" data-testid="no-proof">{PROOF_TEXT.none}</span>)}
                  </Steady></div>
                }>
                  <p>{p.method !== "cash" ? "Look for this in your bank" : `Cash given to ${collector === me ? "you" : collectorName.split(" ")[0]}`}</p>
                  <p className="numerals mt-1.5 text-4xl font-light leading-none tracking-[-0.04em] text-ink">{formatRupees(p.amount_paise)}</p>
                  <div className="mt-4 flex items-center gap-2.5">
                    <Avatar name={name.get(p.player_id) ?? "?"} src={photo.get(p.player_id)} size={36} />
                    <div className="min-w-0">
                      <p className="flex text-[15px] font-semibold text-ink">
                        {name.get(p.player_id)
                          ? <PlayerName teamId={id} playerId={p.player_id} {...who.get(p.player_id)} name={name.get(p.player_id)!} />
                          : "Former player"}
                      </p>
                      <p>Paid {paidWhen(p.paid_at)}</p>
                    </div>
                  </div>
                  {reviewMatchesText(reviewFor.get(p.id) ?? []) && (
                    <p className="mt-3 break-words border-t border-line pt-2.5" data-testid="review-for">
                      For <b className="font-semibold text-ink">{reviewMatchesText(reviewFor.get(p.id) ?? [])}</b>
                    </p>
                  )}
                  {pending.length > 1 && <p className="numerals mt-3">{i + 1} of {pending.length}</p>}
                </Ticket>
                {doubtOf(p) && (
                  <p className="mt-3 rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm font-medium text-gold-ink" role="note" data-testid="payment-doubt">{doubtOf(p)}</p>
                )}
                <div className="space-y-1 text-center text-sm">
                  {p.method === "upi" && proofs.get(p.id) && p.proof_changes ? <p className="mt-2 text-muted">{PROOF_TEXT.changed}</p> : null}
                  {(notReceived.get(p.player_id) ?? 0) > 0 && (
                    <p className="mt-2 font-semibold text-owe">
                      {notReceived.get(p.player_id)} earlier payment{notReceived.get(p.player_id) === 1 ? "" : "s"} not received
                    </p>
                  )}
                  {(takenBack.get(p.player_id) ?? 0) > 0 && (
                    <p className="text-muted" data-testid="taken-back-count">{takenBackText(takenBack.get(p.player_id) ?? 0)}</p>
                  )}
                </div>
                {adminOnly ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2.5"><RejectControl teamId={id} paymentId={p.id} label="Not received" /></div>
                ) : (
                  <ReviewActions teamId={id} paymentId={p.id} method={p.method === "upi" || p.method === "cash" ? p.method : null} said={paymentMethodLabel(p)}
                    first={name.get(p.player_id)?.split(" ")[0] ?? "The player"} tellsPlayer={p.player_id !== me && name.has(p.player_id)} />
                )}
              </li>
            ))}
          </Steady></ul>
        </>
      )}

        {historySection}

        {disputes.length > 0 && (
          <>
            <SectionTitle>Disputes</SectionTitle>
            <p className={`${ui.hint} -mt-2 mb-3`}>Problems players reported to CricSplit</p>
            <ul className="space-y-3" aria-label="Disputes"><Steady>
              {disputes.map((d) => (
                <li key={d.id} className={`${ui.card} p-[1.125rem]`}><ReportSteps who={d.reporter_name} dispute report={d} more={disputeMatches.get(d.id)} /></li>
              ))}
            </Steady></ul>
            <p className={`${ui.hint} mt-3 text-center text-balance`}>If an amount needs fixing, use an adjustment.</p>
          </>
        )}

    </>
  );

  const payBackTab = (
    <>
      <p className="text-center text-[15px] text-muted text-balance">
        {collector === me ? "You're" : `${collectorName} is`} holding <b className="numerals font-semibold text-ink">{formatRupees(held0)}</b>. {moneyNote}
      </p>
      {holders.length === 0 && owed.length === 0 && (
        <div className="mt-4"><EmptyState title="Nobody to pay back">Players who pay a cost upfront show up here.</EmptyState></div>
      )}
        {holders.length > 0 && (
          <>
            <SectionTitle>Team Money Held by Others</SectionTitle>
            <div id="handover" className="scroll-mt-20 space-y-2.5"><Steady>
              <p className={`${ui.hint} px-1.5`}>
                Money a former treasurer (or anyone else) collected stays with them until they hand it over or pay players back.
                When you receive it, record it here.
              </p>
              {holders.map((h) => (
                <div key={h.player_id} className={`${ui.card} px-[1.125rem] py-4`}>
                  <div className="flex items-center gap-3">
                    <Avatar name={h.full_name} src={photo.get(h.player_id)} size={46} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold">{h.full_name}</p>
                      <p className="text-sm text-muted">{h.passOn < h.held_paise ? `Holds ${formatRupees(h.held_paise)}; keeps ${formatRupees(h.held_paise - h.passOn)} the team owes them` : "Holding team money to pass on"}</p>
                    </div>
                    <span className="numerals shrink-0 text-xl font-medium">{formatRupees(h.passOn)}</span>
                  </div>
                  <ActionForm action={recordHandover} className="mt-3.5 flex flex-wrap gap-2.5" floating
                    success={`Recorded: you received ${formatRupees(h.passOn)} from ${h.full_name.split(" ")[0]}.`}>
                    <input type="hidden" name="team" value={id} />
                    <input type="hidden" name="from" value={h.player_id} />
                    <input type="hidden" name="amount" value={(h.passOn / 100).toFixed(2)} />
                    <SubmitButton name="method" value="upi" className={`${ui.button} !w-auto flex-1`} pending="Saving…">
                      Received {formatRupees(h.passOn)} by UPI
                    </SubmitButton>
                    <SubmitButton name="method" value="cash" className={`${ui.buttonGhost} !w-auto flex-1`} pending="Saving…">
                      Received in cash
                    </SubmitButton>
                  </ActionForm>
                  <details className="mt-1.5">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center text-[15px] font-semibold text-muted underline decoration-ink/25 underline-offset-4">Received only part of it?</summary>
                    <ActionForm action={recordHandover} className="mt-1 flex flex-wrap items-center gap-2" floating success="Recorded.">
                      <input type="hidden" name="team" value={id} />
                      <input type="hidden" name="from" value={h.player_id} />
                      <input name="amount" inputMode="decimal" placeholder="₹" required aria-label="Amount received"
                        className={`${ui.input} !w-28`} />
                      <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="…">By UPI</SubmitButton>
                      <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="…">In cash</SubmitButton>
                    </ActionForm>
                  </details>
                </div>
              ))}
            </Steady></div>
          </>
        )}


        {owed.length > 0 && (
          <>
            <SectionTitle>Pay Players Back</SectionTitle>
            <div id="pay-back" className="scroll-mt-20 space-y-2.5">
              <p className={`${ui.hint} px-1.5`}>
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

            <div className={`${ui.card} mt-3`}>
              <Fold icon={<CalendarIcon size={20} />} title="Paid a Different Amount" hint="Or on another day">
                <RecordRefundForm teamId={id} today={todayIST()}
                  players={owed.map((d) => ({ id: d.player_id, name: d.full_name, label: `${whoLabel(d)}, team owes ${formatRupees(-d.net_paise)}` }))} />
              </Fold>
            </div>
          </>
        )}

    </>
  );

  const recordTab = (
    <>
      <p className="mb-4 text-center text-[15px] text-muted">For cash, or UPI a player sent you directly.</p>
        {/* Owner, 13 Dec 2026: with "Players can pay in advance" off, only players who owe are listed,
            and with nobody owing the form gives way to a note (the database refuses the rest anyway). */}
        {waitingReview.length > 0 && (
          <ul className={`${ui.card} mb-4 divide-y divide-line px-[1.125rem]`} aria-label="Already In Review" data-testid="record-in-review"><Steady>
            {waitingReview.map((d) => (
              <li key={d.player_id} className="flex flex-wrap items-center gap-3 py-3.5">
                <Avatar name={d.full_name} src={photo.get(d.player_id)} size={46} />
                <span className="min-w-0 flex-1 basis-40">
                  <b className="block break-words font-semibold">{d.full_name}</b>
                  <span className="block text-sm text-muted">{formatRupees(inReviewBy.get(d.player_id)!.paise)} In Review. Paid you another way? You can approve it as that.</span>
                </span>
                <a href={`#review-${inReviewBy.get(d.player_id)!.first}`} className={`${ui.buttonSmall} min-h-11 shrink-0`}>Approve it instead</a>
              </li>
            ))}
          </Steady></ul>
        )}
        {!access.advanceOpen && recordFrom.length === 0 ? (
          waitingReview.length > 0 ? null : (
          <div className={`${ui.card} px-6 py-[2.125rem] text-center text-[15px] text-muted`} data-testid="record-none">
            <p className="text-lg font-[550] text-ink">Nobody owes the team anything right now.</p>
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
    </>
  );

  mustAnswer();
  return (
    <>
      <GroundPreload photo="bails" />
      <Ground photo="bails" height={101} room={84} className="ground-soft" top={
        <GroundHead back={`/teams/${id}`} space={[82, 173]}>
          <h1 className="sr-only">Payments, {team.name}</h1>
          {/* Nothing to check: the team money instead of a large ₹0 (owner, 24 Dec 2026). */}
          <p className={`${PHOTO_LINE} pt-3.5`}>
            {pending.length > 0 ? `To check, ${pending.length} payment${pending.length === 1 ? "" : "s"}`
              : collector === me ? "Team money you're holding" : `Team money ${collectorName.split(" ")[0]} is holding`}
          </p>
          <PhotoAmount paise={pending.length > 0 ? pending.reduce((t, p) => t + p.amount_paise, 0) : held0} testId="collect-amount" />
          <p className={PHOTO_LINE}>
            {pending.length > 0
              ? <>{collector === me ? "You're" : `${collectorName.split(" ")[0]} is`} holding <span className="numerals">{formatRupees(held0)}</span></>
              : "Nothing to check"}
          </p>
        </GroundHead>
      }>
        <GroundSheet>
          <PageMain className={COLUMN}>
            {adminOnly ? (
              <>
                <p className="mb-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
                  You&apos;re viewing as admin. You can mark payments not received, reverse them, or undo either; approving and recording stay with the captain and treasurer.
                </p>
                {review}
              </>
            ) : (
              <Tabs label="Payments" items={[
                { id: "review", label: "Review", count: pending.length || undefined, content: review },
                { id: "pay-back", label: "Pay Back", content: payBackTab },
                { id: "record", label: "Record", content: recordTab },
              ]} />
            )}
          </PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}
