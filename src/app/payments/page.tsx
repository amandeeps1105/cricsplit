import type { Metadata } from "next";
import Link from "next/link";
import { onlyTeams } from "@shared/batches";
import { Chip, EmptyState, SameNameLine, SectionTitle, TeamBadge } from "@/components/kit";
import { Ground, GroundSheet } from "@/components/Ground";
import { COLUMN, GroundHead, PHOTO_LABEL, PhotoAmount } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { ChevronIcon, ReceiptIcon } from "@/components/icons";
import { PaymentRow } from "@/components/PaymentRow";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { proofLinks } from "@/lib/server/payment-proof";
import { proofStatus } from "@shared/proof";
import { getMyOpenMatches, getMyPaymentMatches, getMyTeams, getSameNameLabels, type Payment } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { shortDate } from "@/lib/format";
import { leftToPay, paidForLabel, paidWhen } from "@shared/payments";
import type { SameName } from "@shared/teams";
import { paymentMethodLabel, type OpenMatch } from "@shared/upi";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments" };


interface Waiver {
  match_id: string; team_id: string; team_name: string; match_date: string; title: string; at: string;
  kind: "waived" | "reduced"; saved_paise: number; reason: string | null;
}

/** A waived or reduced fee among "Your payments": no money moved, so no status, just what it was. */
function WaiverRow({ w, sameName }: { w: Waiver; sameName?: SameName }) {
  return (
    <li>
      <Link href={`/matches/${w.match_id}`} className="flex items-start gap-3 px-[1.125rem] py-4 transition active:opacity-70" data-testid="waiver-row">
        <ReceiptIcon size={24} className="mt-0.5 shrink-0 text-muted" />
        <div className="min-w-0 flex-1"><Steady>
          <p className="break-words font-semibold">{w.team_name}</p>
          <SameNameLine label={sameName} />
          <p className="mt-0.5 break-words text-[13px] text-muted">{w.kind === "waived" ? "Fee waived" : "Fee reduced"}, {w.title}, {shortDate(w.match_date)}</p>
          {w.reason && <p className="mt-0.5 break-words text-[13px] text-muted">Reason: {w.reason}</p>}
        </Steady></div>
        <div className="shrink-0 text-right">
          {Number(w.saved_paise) > 0 && (
            <p className="numerals text-[17px] font-semibold text-muted" title="Your even share of what was waived">
              {w.kind === "reduced" ? "−" : ""}{formatRupees(Number(w.saved_paise))}
            </p>
          )}
          <Chip tone="gold">{w.kind === "waived" ? "Waived" : "Reduced"}</Chip>
        </div>
      </Link>
    </li>
  );
}

/** What there is to pay for in a team: "vs Infosys, 21 Dec", or "3 matches". */
function forMatches(open: OpenMatch[] | undefined) {
  if (!open?.length) return null;
  if (open.length > 1) return `${open.length} matches`;
  return `${open[0].opponent ? `vs ${open[0].opponent}` : "Match"}, ${shortDate(open[0].match_date)}`;
}

export default async function PaymentsTab() {
  const supabase = await createClient();
  const teamsAsked = getMyTeams(supabase);
  const [{ me, teams, managed }, { data: dues }, { data: pays }, { data: claimed }, paidFor, { data: waiverRows }] = await Promise.all([
    teamsAsked,
    supabase.rpc("player_dues"),
    // My own, newest first; not picked out of the whole team's (28 Dec 2026: a busy captain's own could drop off the list).
    teamsAsked.then(({ me }) => supabase
      .from("payments")
      .select("id, team_id, player_id, amount_paise, direction, method, pay_app, utr, note, status, paid_at, rejected_reason, claimed_by_player, not_received, reject_kind, proof_added_at, proof_changes, proof_deleted_at")
      .eq("player_id", me ?? "00000000-0000-0000-0000-000000000000")
      .order("paid_at", { ascending: false })
      .limit(15)),
    // Waiting for approval in the teams I collect for.
    teamsAsked.then(({ managed }) => onlyTeams(supabase.from("payments").select("team_id"), managed.map((t) => t.id)).eq("status", "claimed")),
    getMyPaymentMatches(supabase),
    // Waived and reduced fees (owner, 6 Dec 2026): listed with the payments, they change nothing owed.
    supabase.rpc("my_waivers"),
  ]);
  const waivers = ((waiverRows ?? []) as Waiver[]).slice(0, 15);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const collects = new Set(teams.filter((t) => (t.treasurer_id ?? t.captain_id) === me).map((t) => t.id));
  const { owing, owe } = leftToPay((dues ?? []) as { team_id: string; team_name: string; net_paise: number; pending_claims_paise: number }[], collects);
  const mine = ((pays ?? []) as (Payment & { team_id: string })[]).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) }));
  const sameNameAsked = getSameNameLabels(supabase, teams, me);
  // Which match(es) each team's dues are for (owner, 23 Dec 2026).
  const openAsked = Promise.all(owing.map(async (r) => [r.team_id, await getMyOpenMatches(supabase, r.team_id)] as const));
  // Section T: my own screenshots (5-minute links).
  const myProofs = await proofLinks(supabase, mine.filter((p) => proofStatus(p) === "kept").map((p) => p.id));
  const sameName = await sameNameAsked;
  const openMatches = new Map(await openAsked);
  const logo = new Map(teams.map((t) => [t.id, t.logo_url]));
  const managedIds = new Set(managed.map((t) => t.id));
  const toConfirm = new Map<string, number>();
  for (const p of (claimed ?? []) as { team_id: string }[]) {
    if (managedIds.has(p.team_id)) toConfirm.set(p.team_id, (toConfirm.get(p.team_id) ?? 0) + 1);
  }

  mustAnswer();
  return (
    <>
      <GroundPreload photo="bails" />
      <Ground photo="bails" height={92.31} room={85} top={
        <GroundHead space={[82, 173]}>
          <h1 className="sr-only">Payments</h1>
          <p className={`${PHOTO_LABEL} pt-3.5`}>{owe > 0 ? "Left to pay" : "You're all paid up"}</p>
          <PhotoAmount paise={owe} />
        </GroundHead>
      }>
        <GroundSheet>
          <PageMain className={`${COLUMN} [&>*:first-child]:mt-0`}>
            {owing.length > 0 && (
              <>
                <SectionTitle>To pay</SectionTitle>
                <ul className={`${ui.card} divide-y divide-line`}><Steady>
                  {owing.map((r) => (
                    <li key={r.team_id}>
                      <Link href={`/teams/${r.team_id}/pay`} className="flex min-h-[5rem] items-center gap-3 px-[1.125rem] py-3.5 transition active:opacity-70">
                        <TeamBadge name={r.team_name} size={46} logoUrl={logo.get(r.team_id)} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold">{r.team_name}</span>
                          <SameNameLine label={sameName.get(r.team_id)} />
                          {forMatches(openMatches.get(r.team_id)) && (
                            <span className="block break-words text-sm text-muted" data-testid="to-pay-for">{forMatches(openMatches.get(r.team_id))}</span>
                          )}
                        </span>
                        <span className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5 max-[374px]:flex-col max-[374px]:items-end">
                          <span className="numerals text-xl font-medium">{formatRupees(r.owe)}</span>
                          <span className={`${ui.buttonSmallPrimary} !min-h-9 !px-4 !py-1`}>Pay</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </Steady></ul>
              </>
            )}

            {managed.length > 0 && (
              <>
                <SectionTitle>Teams you collect for</SectionTitle>
                <ul className={`${ui.card} divide-y divide-line`}><Steady>
                  {managed.map((t) => (
                    <li key={t.id}>
                      <Link href={`/teams/${t.id}/payments`} className="flex min-h-[5rem] items-center gap-3 px-[1.125rem] py-3.5 transition active:opacity-70">
                        <TeamBadge name={t.name} size={46} logoUrl={t.logo_url} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold">{t.name}</span>
                          <SameNameLine label={sameName.get(t.id)} />
                          {!toConfirm.get(t.id) && <span className="block text-sm text-muted">Up to date</span>}
                        </span>
                        {toConfirm.get(t.id) && (
                          <span className="numerals shrink-0 rounded-full bg-ball px-2.5 py-0.5 text-sm font-bold text-white">{toConfirm.get(t.id)} In Review</span>
                        )}
                        <ChevronIcon size={18} className="shrink-0 text-muted" />
                      </Link>
                    </li>
                  ))}
                </Steady></ul>
              </>
            )}

            <SectionTitle>Your payments</SectionTitle>
            {mine.length === 0 && waivers.length === 0 ? (
              <EmptyState title="No payments yet">When you pay your team, it shows up here.</EmptyState>
            ) : (
              <ul className={`${ui.card} divide-y divide-line`}><Steady>
                {[...mine.map((p) => ({ at: p.paid_at, p, w: null })), ...waivers.map((w) => ({ at: w.at, p: null, w }))]
                  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
                  .map(({ p, w }) => w ? <WaiverRow key={`w-${w.match_id}`} w={w} sameName={sameName.get(w.team_id)} /> : p && (
                    <PaymentRow key={p.id} p={p} teamId={p.team_id} title={name.get(p.team_id) ?? "Team"} under={<SameNameLine label={sameName.get(p.team_id)} />}
                      proofUrl={myProofs.get(p.id) ?? null} paidFor={paidForLabel(p, paidFor.get(p.id))}>
                      {p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}, {paidWhen(p.paid_at)}
                    </PaymentRow>
                  ))}
              </Steady></ul>
            )}
          </PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}
