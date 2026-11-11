import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chip, HeroCard, HeroHeader, SectionTitle } from "@/components/kit";
import { WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { collectorOf, getMe, getMyBalance, getPlayersOwed, getRoster, getTeam, getTeamPayments, upiForPayment, type Payment } from "@/lib/data";
import { UpiApps } from "@/components/UpiApps";
import { PayBackList } from "../PayBackList";
import { paymentMethodLabel } from "@/lib/upi";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime } from "@/lib/format";
import { waLink } from "@/lib/share";
import { PayPanel } from "./PayPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pay" };

function statusOf(p: Payment) {
  if (p.status === "claimed") return { label: "In Review", tone: "gold" } as const;
  if (p.status === "confirmed") return { label: "Paid", tone: "green" } as const;
  return { label: p.not_received ? "Not received" : "Reversed", tone: "red" } as const;
}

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
  const [roster, { net, pending, balance: ownBalance, held }, payments, payeeUpi] = await Promise.all([
    getRoster(supabase, id),
    getMyBalance(supabase, id),
    getTeamPayments(supabase, id, 20),
    upiForPayment(supabase, id, collectorOf(team)),
  ]);
  const mine = payments.filter((p) => p.player_id === me);
  const payeeId = collectorOf(team);
  const iCollect = payeeId === me;
  // The collector never pays himself: a positive position is money he's holding.
  // Anyone else pays only their own dues; team money they hold (say as a former
  // treasurer) is handed over or used to pay players back, below.
  const balance = iCollect ? Math.min(0, net) : ownBalance;
  const holding = iCollect ? Math.max(0, net) : 0;
  const heldByMe = iCollect ? 0 : held;
  // Pass on only what's held beyond what the team owes me; that part is mine to keep.
  const passOn = Math.min(heldByMe, Math.max(0, net));
  // What the team still owes me after counting any team money I hold.
  const teamOwesMe = Math.max(0, -(iCollect ? balance : net));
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
  };
  const toPay = Math.max(0, balance - pending);

  return (
    <>
      <HeroHeader back={`/teams/${id}`} eyebrow={team.name} title={iCollect ? "Team money" : "Pay your dues"} />
      <main className={ui.pageHero}>
        <HeroCard>
          <p className="text-sm font-semibold capitalize text-muted">
            {iCollect ? "Team money you're holding" : toPay > 0 ? "Left to pay" : "Nothing left to pay"}
          </p>
          <p className={`numerals text-[2.6rem] font-extrabold leading-tight ${!iCollect && toPay > 0 ? "text-owe" : "text-pitch"}`}>
            {formatRupees(iCollect ? holding : toPay)}
          </p>
          {iCollect && (
            <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
              You collect this team's payments, so there's nothing for you to pay. Your own share comes out of what you collect.
            </p>
          )}
          {pending > 0 && (
            <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
              {formatRupees(pending)} you've paid is In Review. Your payment time is locked; {payee.name.split(" ")[0]} will approve it.
            </p>
          )}
          {teamOwesMe > 0 && (
            <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
              The team owes you {formatRupees(teamOwesMe)}. {payee.name.split(" ")[0]} will pay you back.
            </p>
          )}
        </HeroCard>

        {sent && (
          <div className={`${ui.success} mt-4 flex flex-wrap items-center justify-between gap-2`} role="status">
            <span>Submitted. It's In Review until {payee.name.split(" ")[0]} approves it, and your time is locked.</span>
            <a
              className="inline-flex items-center gap-1.5 font-semibold underline-offset-2 hover:underline"
              href={waLink(`Hi ${payee.name.split(" ")[0]}, I've paid my cricket dues for ${team.name}. It's In Review on CricSplit, please approve it.`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon size={16} /> Let them know
            </a>
          </div>
        )}


        {passOn > 0 && (
          <>
            <SectionTitle>Team money you&apos;re holding</SectionTitle>
            <div className={`${ui.card} p-4`}>
              <p className="numerals text-3xl font-extrabold">{formatRupees(passOn)}</p>
              <p className="mt-1 text-sm text-muted">
                You collected this for the team. Pay back players the team owes from it, then hand the rest to{" "}
                {payee.name.split(" ")[0]}, who collects for the team now.
                {passOn < heldByMe && ` You keep the other ${formatRupees(heldByMe - passOn)}: the team owes you that.`}
              </p>
              {payee.upiForLink && (
                <div className="mt-3">
                  <UpiApps compactLabel={`Hand ${formatRupees(passOn)} to ${payee.name.split(" ")[0]} by UPI`}
                    payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: passOn, note: `CricSplit ${team.name} team money` }} />
                </div>
              )}
              <p className="mt-2 text-xs text-muted">{payee.name.split(" ")[0]} records it as received on their Payments screen.</p>
            </div>
            {owedToOthers.length > 0 && (
              <>
                <p className={`${ui.hint} mb-2 mt-4`}>Players the team owes:</p>
                <PayBackList teamId={id} teamName={team.name} owed={owedToOthers} upi={owedUpi} holdingHint />
              </>
            )}
          </>
        )}

        {toPay > 0 && !iCollect && (
          <div className="mt-5">
            <PayPanel teamId={id} teamName={team.name} owedPaise={toPay} payee={payee} />
          </div>
        )}

        {mine.length > 0 && (
          <>
            <SectionTitle>Your payments</SectionTitle>
            <ul className={`${ui.card} divide-y divide-line`}>
              {mine.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}
                    </p>
                    <p className="text-xs text-muted">
                      {shortDateTime(p.paid_at)}
                      {p.utr ? `, UTR ${p.utr}` : ""}
                      {p.status === "rejected" && p.rejected_reason ? `. ${p.rejected_reason}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="numerals text-lg font-bold">{formatRupees(p.amount_paise)}</p>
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
