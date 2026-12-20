import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar, Chip, HeroCard, HeroHeader, SectionTitle, TeamBadge } from "@/components/kit";
import { CountUp } from "@/components/CountUp";
import Link from "next/link";
import { CheckIcon, ClockIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { MyProof } from "@/components/MyProof";
import { TakeBack } from "@/components/TakeBack";
import { proofLinks } from "@/lib/server/payment-proof";
import { proofStatus } from "@shared/proof";
import { collectorOf, getMe, getMyBalance, getPlayersOwed, getRoster, getTeam, getMyPaymentMatches, getMyTeams, getSameNameLabels, getMyOpenMatches, getMyPayRef, getTeamPayments, upiForPayment, upiRecentlyChanged, type Payment } from "@/lib/data";
import { PayByQr } from "@/components/PayByQr";
import { PayBackList } from "../PayBackList";
import { paymentMethodLabel } from "@/lib/upi";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime } from "@/lib/format";
import { waLink } from "@/lib/share";
import { PayPanel } from "./PayPanel";
import { paidForLabel, paidWhen, paymentStatus, payPosition } from "@shared/payments";
import { UpiChangedWarning } from "./UpiChangedWarning";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pay" };

const statusOf = (p: Payment) => paymentStatus(p);

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string }>;
}) {
  const { id } = await params;
  const { sent } = await searchParams;
  const supabase = await createClient();
  const [team, me] = await Promise.all([getTeam(supabase, id), getMe(supabase)]);
  if (!team || !me) notFound();
  const [roster, { net, pending, balance: ownBalance, held }, payments, payeeUpi, payeeUpiChangedAt, paidFor, payRef, openMatches, sameName] = await Promise.all([
    getRoster(supabase, id),
    getMyBalance(supabase, id),
    getTeamPayments(supabase, id, 20),
    upiForPayment(supabase, id, collectorOf(team)),
    upiRecentlyChanged(supabase, id, collectorOf(team)),
    getMyPaymentMatches(supabase, id),
    getMyPayRef(supabase, id),
    getMyOpenMatches(supabase, id),
    // Another of my teams has this name: say whose this one is (W31).
    getMyTeams(supabase).then(({ teams }) => getSameNameLabels(supabase, teams, me)).then((m) => m.get(id)),
  ]);
  const mine = payments.filter((p) => p.player_id === me);
  // Section T: my own screenshots (5-minute links).
  const myProofs = await proofLinks(supabase, mine.filter((p) => proofStatus(p) === "kept").map((p) => p.id));
  const payeeId = collectorOf(team);
  const iCollect = payeeId === me;
  // The collector never pays himself: a positive position is money he's holding.
  // Anyone else pays only their own dues; team money they hold (say as a former
  // treasurer) is handed over or used to pay players back, below.
  const { holding, heldByMe, passOn, teamOwesMe, toPay } = payPosition({ balance: ownBalance, pending, held, net }, iCollect);
  const owedToOthers = passOn > 0 ? (await getPlayersOwed(supabase, id)).filter((o) => o.player_id !== me && o.player_id !== payeeId) : [];
  const owedUpi = Object.fromEntries(
    await Promise.all(owedToOthers.map(async (o) => [o.player_id, await upiForPayment(supabase, id, o.player_id)] as const)),
  );
  const payeeRow = roster.find((r) => r.player_id === payeeId);
  const payee = {
    name: payeeRow?.full_name ?? "the treasurer",
    upiMasked: payeeRow?.upi_id ?? null,
    // The real ID goes only into the payment link, never on screen.
    upiForLink: payeeUpi,
    role: team.treasurer_id ? "Treasurer" : "Captain",
    // Changed in the last 48 hours: players check before paying (G1).
    upiChangedAt: iCollect ? null : payeeUpiChangedAt,
  };
  // The payment just submitted (newest first), for the receipt.
  const lastClaim = sent ? mine.find((p) => p.status === "claimed" && p.direction === "in") : undefined;

  return (
    <>
      <HeroHeader back={`/teams/${id}`} title={iCollect ? "Team money" : "Pay your dues"}
        eyebrow={sameName ? (
          <span className="mb-2 flex items-center gap-2.5">
            <TeamBadge name={team.name} logoUrl={team.logo_url} size={36} />
            <span className="min-w-0 break-words" data-testid="same-name">{team.name}<br />{sameName.text}</span>
          </span>
        ) : team.name} />
      <main className={ui.pageHero}>
        <HeroCard live={!sent}>
          <p className="label-mono text-muted">
            {iCollect ? "Team money you're holding" : toPay > 0 ? "Left to pay" : "Nothing left to pay"}
          </p>
          <p className={`mt-3 text-[3rem] ${!iCollect && toPay === 0 ? "text-pitch" : "text-ink"}`}>
            <CountUp paise={iCollect ? holding : toPay} />
          </p>
          {!iCollect && (
            <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-4">
              <Avatar name={payee.name} src={payeeRow?.avatar_url} size={38} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{payee.name}</p>
                <p className="truncate text-[13px] text-muted">{payee.role}</p>
              </div>
            </div>
          )}
          {iCollect && (
            <p className="mt-3 border-t border-white/10 pt-3 text-sm text-muted">
              You collect this team's payments, so there's nothing for you to pay. Your own share comes out of what you collect.
            </p>
          )}
          {pending > 0 && !sent && (
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-gold-soft px-3 py-2 text-sm text-gold-ink">
              <ClockIcon size={16} className="mt-0.5 shrink-0" />
              <span>{formatRupees(pending)} you've paid is In Review. Your payment time is locked; {payee.name.split(" ")[0]} will approve it.</span>
            </p>
          )}
          {teamOwesMe > 0 && (
            <p className="mt-3 border-t border-white/10 pt-3 text-sm text-muted">
              The team owes you {formatRupees(teamOwesMe)}. {payee.name.split(" ")[0]} will pay you back.
            </p>
          )}
        </HeroCard>

        {sent && (
          <section className="mt-5 animate-rise" role="status">
            <div className="text-center">
              <span className="mx-auto grid h-[4.5rem] w-[4.5rem] place-items-center rounded-full p-[3px] shadow-[0_18px_36px_-18px_rgb(11_15_20/0.6)]"
                style={{ background: "conic-gradient(#ff8fb8, #ffc978, #7febc4, #8faeff, #c79bff, #ff8fb8)" }}>
                <span className="grid h-full w-full place-items-center rounded-full bg-cta text-cta-ink"><CheckIcon size={30} strokeWidth={2.4} /></span>
              </span>
              <h2 className="mt-3 font-display text-2xl font-semibold">Sent for review</h2>
              <p className="mx-auto mt-1.5 max-w-xs text-sm text-muted">
                Submitted. It&apos;s In Review until {payee.name.split(" ")[0]} approves it, and your time is locked.
              </p>
            </div>
            {lastClaim && (
              <div className={`${ui.card} relative mt-4`}>
                <div className="px-5 pb-4 pt-5 text-center">
                  <p className="label-mono text-muted">Amount</p>
                  <p className="mt-2 text-[2.4rem]"><CountUp paise={lastClaim.amount_paise} /></p>
                  <span className="mt-2 inline-flex"><Chip tone="gold">In Review</Chip></span>
                </div>
                {/* Tear-off line with notches, like a receipt stub. */}
                <div aria-hidden className="relative mx-5 border-t-2 border-dashed border-line">
                  <span className="absolute -left-8 -top-3 h-6 w-6 rounded-full border border-line bg-chalk [clip-path:inset(0_0_0_50%)]" />
                  <span className="absolute -right-8 -top-3 h-6 w-6 rounded-full border border-line bg-chalk [clip-path:inset(0_50%_0_0)]" />
                </div>
                <dl className="px-5 py-3 text-sm">
                  {[
                    ["To", payee.name],
                    ["Team", team.name],
                    ...(sameName?.captain ? [["Captain", sameName.captain === "you" ? "You" : sameName.captain]] : []),
                    ...(sameName?.shortId ? [["Team ID", sameName.shortId]] : []),
                    ["How", paymentMethodLabel(lastClaim)],
                    ...(lastClaim.utr ? [["UTR", lastClaim.utr]] : []),
                    ...(lastClaim.pay_ref ? [["Reference", lastClaim.pay_ref]] : []),
                    ["Time locked", shortDateTime(lastClaim.paid_at)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 py-1.5">
                      <dt className="text-muted">{k}</dt>
                      <dd className={`truncate font-semibold ${k === "UTR" || k === "Reference" || k === "Time locked" ? "label-mono text-[12px] normal-case tracking-normal" : ""}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <div className="mt-4 grid gap-2">
              <a className={ui.buttonWhatsApp}
                href={waLink(`Hi ${payee.name.split(" ")[0]}, I've paid my cricket dues for ${team.name}. It's In Review on CricSplit, please approve it.`)}
                target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon size={18} /> Let them know
              </a>
              <Link href="/dashboard" className={ui.buttonGhost}>Done</Link>
            </div>
          </section>
        )}

        {passOn > 0 && (
          <>
            <SectionTitle>Team money you&apos;re holding</SectionTitle>
            <div className={`${ui.card} p-4`}>
              <p className="numerals text-3xl font-semibold">{formatRupees(passOn)}</p>
              <p className="mt-1 text-sm text-muted">
                You collected this for the team. Pay back players the team owes from it, then hand the rest to{" "}
                {payee.name.split(" ")[0]}, who collects for the team now.
                {passOn < heldByMe && ` You keep the other ${formatRupees(heldByMe - passOn)}: the team owes you that.`}
              </p>
              {payee.upiForLink && (
                <div className="mt-3">
                  {payee.upiChangedAt && <UpiChangedWarning name={payee.name} role={payee.role} at={payee.upiChangedAt} />}
                  <PayByQr compactLabel={`Hand ${formatRupees(passOn)} to ${payee.name.split(" ")[0]} by UPI`} payTo={payee.name.split(" ")[0]}
                    payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: passOn, note: `CricSplit ${team.name} team money` }} />
                </div>
              )}
              <p className="mt-2 text-xs text-muted">{payee.name.split(" ")[0]} records it as received on their Payments screen.</p>
            </div>
            {owedToOthers.length > 0 && (
              <>
                <p className={`${ui.hint} mb-2 mt-4`}>Players the team owes:</p>
                <PayBackList teamId={id} teamName={team.name} owed={owedToOthers} upi={owedUpi} holdingHint holdingPaise={heldByMe} />
              </>
            )}
          </>
        )}

        {toPay > 0 && !iCollect && (
          <div className="mt-5">
            <PayPanel teamId={id} teamName={team.name} owedPaise={toPay} payee={payee} payRef={payRef} openMatches={openMatches} />
          </div>
        )}

        {mine.length > 0 && (
          <>
            <SectionTitle>Your payments</SectionTitle>
            <ul className={`${ui.card} divide-y divide-line`}>
              {mine.map((p) => (
                <li key={p.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {paidWhen(p.paid_at)}
                      {p.utr ? `, UTR ${p.utr}` : ""}
                      {p.pay_ref ? `, ref ${p.pay_ref}` : ""}
                      {p.status === "rejected" && p.rejected_reason ? `. ${p.rejected_reason}` : ""}
                    </p>
                    {paidForLabel(p, paidFor.get(p.id)) && <p className="mt-0.5 text-xs text-muted" data-testid="paid-for">{paidForLabel(p, paidFor.get(p.id))}</p>}
                    {p.method === "upi" && (p.claimed_by_player ? p.direction === "in" : proofStatus(p) !== "none") && (
                      <MyProof paymentId={p.id} teamId={id} url={myProofs.get(p.id) ?? null} inReview={p.status === "claimed" && !!p.claimed_by_player}
                        hasProof={!!p.proof_added_at} changes={p.proof_changes ?? 0} deleted={proofStatus(p) === "deleted"} />
                    )}
                    {p.status === "claimed" && p.claimed_by_player && p.direction === "in" && (
                      <TakeBack paymentId={p.id} teamId={id} amountPaise={p.amount_paise} />
                    )}
                    {p.direction === "in" && p.method !== "write_off" && (
                      <Link href={`/report?payment=${p.id}`} prefetch={false} className="text-xs font-semibold text-muted underline underline-offset-2">Report a problem</Link>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="numerals text-[17px] font-semibold">{formatRupees(p.amount_paise)}</p>
                    <Chip tone={statusOf(p).tone}>{statusOf(p).label}</Chip>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}
