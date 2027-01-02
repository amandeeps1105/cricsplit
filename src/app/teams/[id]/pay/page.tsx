import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar, SectionTitle, TeamBadge } from "@/components/kit";
import { Ground, GroundSheet } from "@/components/Ground";
import { COLUMN, GroundHead, PHOTO_LINE, PhotoAmount } from "@/components/GroundHead";
import ball from "@/assets/under-lights/ball.webp";
import { GroundPreload } from "@/components/GroundPreload";
import { PaymentRow } from "@/components/PaymentRow";
import { PageMain, Steady } from "@/components/Steady";
import Link from "next/link";
import { ReviewIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { proofLinks } from "@/lib/server/payment-proof";
import { proofStatus } from "@shared/proof";
import { collectorOf, getMe, getMyBalance, getPlayersOwed, getRoster, getTeam, getMyPaymentMatches, getMyTeams, getSameNameLabels, getMyOpenMatches, getMyPayRef, getTeamPayments, upiForPayment, upiRecentlyChanged } from "@/lib/data";
import { PayByQr } from "@/components/PayByQr";
import { PayBackList } from "../PayBackList";
import { paymentMethodLabel } from "@/lib/upi";
import { formatRupees } from "@/lib/money/split";
import { clockTime, shortDateTime } from "@/lib/format";
import { waLink } from "@/lib/share";
import { PayPanel } from "./PayPanel";
import { PaymentSteps } from "./PaymentSteps";
import { OnFirstStep, PayAmount, PayBack, PayStepLabel, PaySteps } from "./PaySteps";
import { paidForLabel, paidWhen, payPosition } from "@shared/payments";
import { UpiChangedWarning } from "./UpiChangedWarning";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pay" };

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

  const first = payee.name.split(" ")[0];
  const paying = toPay > 0 && !iCollect && !lastClaim;

  // Another of my teams has this name: whose this one is (W31).
  const whose = sameName && (
    <div className="flex items-center gap-2.5 pt-3">
      <TeamBadge name={team.name} logoUrl={team.logo_url} size={36} />
      <span className="min-w-0 break-words text-sm font-medium" data-testid="same-name">{team.name}<br />{sameName.text}</span>
    </div>
  );
  const history = mine.length > 0 && (
    <>
      <SectionTitle>Your payments</SectionTitle>
      <ul className={`${ui.card} divide-y divide-line`}><Steady>
        {mine.map((p) => (
          <PaymentRow key={p.id} p={p} teamId={id} proofUrl={myProofs.get(p.id) ?? null} paidFor={paidForLabel(p, paidFor.get(p.id))}
            title={p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}>
            {paidWhen(p.paid_at)}
            {p.utr ? `, UTR ${p.utr}` : ""}
            {p.pay_ref ? `, ref ${p.pay_ref}` : ""}
            {p.status === "rejected" && p.rejected_reason ? `. ${p.rejected_reason}` : ""}
          </PaymentRow>
        ))}
      </Steady></ul>
    </>
  );

  // Just submitted: the amount beside the ball, where the payment stands, and the receipt.
  if (lastClaim) {
    return (
      <>
        <Ground photo="ball" height={100} room={0} className="ground-ball" top={
          <GroundHead start={<TeamLine name={team.name} />} space={[0, -52]}>
            <h1 className="sr-only">Payment sent</h1>
            {whose}
            <div className="flex items-center gap-2">
              <div role="status" className="min-w-0 flex-1">
                <p className="flex items-center gap-2 pt-2 text-[17px] font-semibold"><ReviewIcon size={26} /> In Review</p>
                <PhotoAmount paise={lastClaim.amount_paise} room={44} />
                <p className={`${PHOTO_LINE} mt-1.5`}>Your payment time is locked.</p>
              </div>
              {/* The owner's own picture of a ball; the background is cut away, nothing else is changed. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="ball-photo"><img src={ball.src} alt="" width={172} height={172} fetchPriority="high" decoding="sync" /></span>
            </div>
          </GroundHead>
        }>
          <GroundSheet>
            <PageMain className={COLUMN}>
              <PaymentSteps sentAt={clockTime(lastClaim.paid_at)} checker={first} />
              <div className="flex gap-2.5">
                <a className={`${ui.button} min-w-0 flex-1`}
                  href={waLink(`Hi ${first}, I've paid my cricket dues for ${team.name}. It's In Review on CricSplit, please approve it.`)}
                  target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon size={18} /> Let Them Know
                </a>
                <Link href="/dashboard" className={`${ui.buttonGhost} !w-auto shrink-0 !px-7`}>Done</Link>
              </div>
              <SectionTitle>Receipt</SectionTitle>
              <dl className={`${ui.card} px-5 py-3 text-[15px]`}><Steady>
                {[
                  ["To", payee.name],
                  ["Team", team.name],
                  ...(sameName?.captain ? [["Captain", sameName.captain === "you" ? "You" : sameName.captain]] : []),
                  ...(sameName?.shortId ? [["Team ID", sameName.shortId]] : []),
                  ["Amount", formatRupees(lastClaim.amount_paise)],
                  ["How", paymentMethodLabel(lastClaim)],
                  ...(lastClaim.utr ? [["UTR", lastClaim.utr]] : []),
                  ...(lastClaim.pay_ref ? [["Reference", lastClaim.pay_ref]] : []),
                  ["Time locked", shortDateTime(lastClaim.paid_at)],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4 py-1.5">
                    <dt className="shrink-0 text-muted">{k}</dt>
                    <dd className="numerals min-w-0 break-words text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </Steady></dl>
              {toPay > 0 && !iCollect && (
                <div className={`${ui.card} mt-3 flex items-center justify-between gap-3 px-5 py-3.5`} data-testid="still-owe">
                  <span className="text-muted">You still owe <span className="numerals ml-1 text-xl font-medium text-ink">{formatRupees(toPay)}</span></span>
                  <Link href={`/teams/${id}/pay`} className={ui.buttonSmallPrimary}>Pay</Link>
                </div>
              )}
              {history}
            </PageMain>
          </GroundSheet>
        </Ground>
      </>
    );
  }

  mustAnswer();
  return (
    <PaySteps key={toPay} owedPaise={toPay}>
      <GroundPreload photo="crease" />
      <Ground photo="crease" height={95.38} room={87} top={
        <GroundHead space={[84, 174]} start={
          <div className="flex min-w-0 items-center gap-3">
            <PayBack href={`/teams/${id}`} />
            <div className="min-w-0">
              {paying && <PayStepLabel />}
              {!sameName && <TeamLine name={team.name} quiet={paying} />}
            </div>
          </div>
        }>
          <h1 className="sr-only">{iCollect ? "Team money" : "Pay your dues"}</h1>
          {whose}
          <div className="flex items-center gap-2 pt-[1.125rem]">
            {paying && <Avatar name={payee.name} src={payeeRow?.avatar_url} size={26} />}
            <p className={PHOTO_LINE}>
              {iCollect ? "Team money you're holding" : paying ? `To ${payee.name}, ${payee.role.toLowerCase()}` : "Nothing left to pay"}
            </p>
          </div>
          {paying ? <PayAmount /> : <PhotoAmount paise={iCollect ? holding : toPay} room={64} />}
        </GroundHead>
      }>
        <GroundSheet>
          <PageMain className={COLUMN}>
            <OnFirstStep>
              {iCollect ? (
                <p className={`${ui.card} px-5 py-4 text-[15px] text-muted`}>
                  You collect this team&apos;s payments, so there&apos;s nothing for you to pay. Your own share comes out of what you collect.
                </p>
              ) : !paying && (
                <div className={`${ui.card} flex items-center gap-3 px-5 py-3.5`}>
                  <Avatar name={payee.name} src={payeeRow?.avatar_url} size={40} />
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{payee.name}</p>
                    <p className="text-sm text-muted">{payee.role}, collects for {team.name}</p>
                  </div>
                </div>
              )}
              {pending > 0 && (
                <p className="mb-4 mt-3 flex items-start gap-2.5 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink first:mt-0">
                  <ReviewIcon size={20} className="shrink-0" />
                  <span>{formatRupees(pending)} you&apos;ve paid is In Review. Your payment time is locked; {first} will approve it.</span>
                </p>
              )}
              {teamOwesMe > 0 && (
                <p className={`${ui.card} mb-4 mt-3 px-5 py-4 text-[15px] text-muted first:mt-0`}>
                  The team owes you {formatRupees(teamOwesMe)}.{" "}
                  {iCollect ? "You collect the payments, so keep it from what players pay." : `${first} will pay you back.`}
                </p>
              )}
              {passOn > 0 && (
                <div className="mb-3 [&>*:first-child]:mt-0"><Steady>
                  <SectionTitle>Team money you&apos;re holding</SectionTitle>
                  <div className={`${ui.card} p-5`}><Steady>
                    <p className="numerals text-3xl font-medium">{formatRupees(passOn)}</p>
                    <p className="mt-1 text-sm text-muted">
                      You collected this for the team. Pay back players the team owes from it, then hand the rest to{" "}
                      {first}, who collects for the team now.
                      {passOn < heldByMe && ` You keep the other ${formatRupees(heldByMe - passOn)}: the team owes you that.`}
                    </p>
                    {payee.upiForLink && (
                      <div className="mt-3">
                        {payee.upiChangedAt && <div className="mb-3"><UpiChangedWarning name={payee.name} role={payee.role} at={payee.upiChangedAt} /></div>}
                        <PayByQr compactLabel={`Hand ${formatRupees(passOn)} to ${first} by UPI`} payTo={first}
                          payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: passOn, note: `CricSplit ${team.name} team money` }} />
                      </div>
                    )}
                    <p className="mt-2 text-xs text-muted">{first} records it as received on their Payments screen.</p>
                  </Steady></div>
                  {owedToOthers.length > 0 && (
                    <>
                      <p className={`${ui.hint} mb-2 mt-4`}>Players the team owes:</p>
                      <PayBackList teamId={id} teamName={team.name} owed={owedToOthers} upi={owedUpi} holdingHint holdingPaise={heldByMe} />
                    </>
                  )}
                  {paying && <SectionTitle>Your dues</SectionTitle>}
                </Steady></div>
              )}
            </OnFirstStep>
            {paying && <PayPanel teamId={id} teamName={team.name} owedPaise={toPay} payee={payee} payRef={payRef} payer={roster.find((r) => r.player_id === me)?.full_name} openMatches={openMatches} />}
            <OnFirstStep>{history}</OnFirstStep>
          </PageMain>
        </GroundSheet>
      </Ground>
    </PaySteps>
  );
}

/** Which team this is, in the row with the back arrow. */
function TeamLine({ name, quiet = false }: { name: string; quiet?: boolean }) {
  return <span className={`block break-words leading-tight ${quiet ? "text-sm font-medium text-ink/85" : "font-semibold"}`}>{name}</span>;
}
