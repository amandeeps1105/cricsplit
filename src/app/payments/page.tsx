import type { Metadata } from "next";
import Link from "next/link";
import { CountUp } from "@/components/CountUp";
import { Chip, EmptyState, HeroCard, HeroHeader, SameNameLine, SectionTitle, TeamBadge } from "@/components/kit";
import { ChevronIcon } from "@/components/icons";
import { PageMain } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { MyProof } from "@/components/MyProof";
import { proofLinks } from "@/lib/server/payment-proof";
import { proofStatus } from "@shared/proof";
import { getMyPaymentMatches, getMyTeams, getSameNameLabels, type Payment } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { shortDate } from "@/lib/format";
import { leftToPay, paidForLabel, paidWhen, paymentStatus } from "@shared/payments";
import type { SameName } from "@shared/teams";
import { TakeBack } from "@/components/TakeBack";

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
      <Link href={`/matches/${w.match_id}`} className="flex items-center gap-3 px-4 py-3" data-testid="waiver-row">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{w.team_name}</p>
          <SameNameLine label={sameName} />
          <p className="text-xs text-muted">{w.kind === "waived" ? "Fee waived" : "Fee reduced"}, {w.title}, {shortDate(w.match_date)}</p>
          {w.reason && <p className="truncate text-xs text-muted">Reason: {w.reason}</p>}
        </div>
        <div className="text-right">
          {Number(w.saved_paise) > 0 && (
            <p className="numerals font-semibold text-muted" title="Your even share of what was waived">
              {w.kind === "reduced" ? "−" : ""}{formatRupees(Number(w.saved_paise))}
            </p>
          )}
          <Chip tone="gold">{w.kind === "waived" ? "Waived" : "Reduced"}</Chip>
        </div>
      </Link>
    </li>
  );
}

export default async function PaymentsTab() {
  const supabase = await createClient();
  const [{ me, teams, managed }, { data: dues }, { data: pays }, paidFor, { data: waiverRows }] = await Promise.all([
    getMyTeams(supabase),
    supabase.rpc("player_dues"),
    supabase
      .from("payments")
      .select("id, team_id, player_id, amount_paise, direction, method, utr, note, status, paid_at, rejected_reason, claimed_by_player, not_received, reject_kind, proof_added_at, proof_changes, proof_deleted_at")
      .order("paid_at", { ascending: false })
      .limit(60),
    getMyPaymentMatches(supabase),
    // Waived and reduced fees (owner, 6 Dec 2026): listed with the payments, they change nothing owed.
    supabase.rpc("my_waivers"),
  ]);
  const waivers = ((waiverRows ?? []) as Waiver[]).slice(0, 15);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const collects = new Set(teams.filter((t) => (t.treasurer_id ?? t.captain_id) === me).map((t) => t.id));
  const { owing, owe } = leftToPay((dues ?? []) as { team_id: string; team_name: string; net_paise: number; pending_claims_paise: number }[], collects);
  const payments = ((pays ?? []) as (Payment & { team_id: string })[]).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) }));
  const mine = payments.filter((p) => p.player_id === me).slice(0, 15);
  const sameNameAsked = getSameNameLabels(supabase, teams, me);
  // Section T: my own screenshots (5-minute links).
  const myProofs = await proofLinks(supabase, mine.filter((p) => proofStatus(p) === "kept").map((p) => p.id));
  const sameName = await sameNameAsked;
  const logo = new Map(teams.map((t) => [t.id, t.logo_url]));
  // Two teams with the same name to pay: the buttons get badges too (all of them, so they line up).
  const badges = owing.some((r) => sameName.has(r.team_id));
  const managedIds = new Set(managed.map((t) => t.id));
  const toConfirm = new Map<string, number>();
  for (const p of payments) {
    if (p.status === "claimed" && managedIds.has(p.team_id)) toConfirm.set(p.team_id, (toConfirm.get(p.team_id) ?? 0) + 1);
  }

  return (
    <>
      <HeroHeader title="Payments" eyebrow="Pay and get paid" />
      <PageMain className={ui.pageHero}>
        <HeroCard>
          <p className="label-mono text-muted">{owe > 0 ? "Left to pay" : "Nothing left to pay"}</p>
          <p className={`mt-3 text-[3rem] ${owe > 0 ? "text-ink" : "text-pitch"}`}><CountUp paise={owe} /></p>
          {owing.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {owing.map((r) => (
                <li key={r.team_id}>
                  <Link href={`/teams/${r.team_id}/pay`}
                    className="flex items-center gap-3 rounded-3xl bg-cta px-4 py-3.5 text-cta-ink shadow-[0_14px_26px_-16px_rgb(11_15_20/0.6)] active:scale-[0.99]">
                    {badges && <TeamBadge name={r.team_name} size={36} logoUrl={logo.get(r.team_id)} />}
                    <span className="min-w-0 flex-1 font-semibold">
                      Pay {r.team_name}
                      <SameNameLine label={sameName.get(r.team_id)} className="text-cta-ink/75" />
                    </span>
                    <span className="numerals text-[17px] font-semibold">{formatRupees(r.owe)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm font-semibold text-pitch">You're all paid up.</p>
          )}
        </HeroCard>

        {managed.length > 0 && (
          <>
            <SectionTitle>Teams you collect for</SectionTitle>
            <ul className="space-y-2.5">
              {managed.map((t) => (
                <li key={t.id}>
                  <Link href={`/teams/${t.id}/payments`}
                    className="flex items-center gap-3 rounded-3xl bg-card px-4 py-3.5 border border-line shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)] active:scale-[0.99]">
                    <TeamBadge name={t.name} size={40} logoUrl={t.logo_url} />
                    <span className="min-w-0 flex-1 font-bold">{t.name}<SameNameLine label={sameName.get(t.id)} /></span>
                    {toConfirm.get(t.id) ? (
                      <span className="numerals rounded-full bg-ball px-2.5 py-0.5 text-sm font-bold text-white">{toConfirm.get(t.id)} In Review</span>
                    ) : (
                      <span className="text-sm text-muted">Up to date</span>
                    )}
                    <ChevronIcon size={18} className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <SectionTitle>Your payments</SectionTitle>
        {mine.length === 0 && waivers.length === 0 ? (
          <EmptyState title="No payments yet">When you pay your team, it shows up here.</EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line`}>
            {[...mine.map((p) => ({ at: p.paid_at, p, w: null })), ...waivers.map((w) => ({ at: w.at, p: null, w }))]
              .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
              .map(({ p, w }) => w ? <WaiverRow key={`w-${w.match_id}`} w={w} sameName={sameName.get(w.team_id)} /> : p && (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name.get(p.team_id) ?? "Team"}</p>
                  <SameNameLine label={sameName.get(p.team_id)} />
                  <p className="text-xs text-muted">
                    {p.direction === "out" ? "Paid back to you" : p.method === "cash" ? "Cash" : p.method === "write_off" ? "Written off" : "UPI"}, {paidWhen(p.paid_at)}
                  </p>
                  {paidForLabel(p, paidFor.get(p.id)) && <p className="truncate text-xs text-muted" data-testid="paid-for">{paidForLabel(p, paidFor.get(p.id))}</p>}
                  {p.method === "upi" && (p.claimed_by_player ? p.direction === "in" : proofStatus(p) !== "none") && (
                    <MyProof paymentId={p.id} teamId={p.team_id} url={myProofs.get(p.id) ?? null} inReview={p.status === "claimed" && !!p.claimed_by_player}
                      hasProof={!!p.proof_added_at} changes={p.proof_changes ?? 0} deleted={proofStatus(p) === "deleted"} />
                  )}
                  {p.status === "claimed" && p.claimed_by_player && p.direction === "in" && (
                    <TakeBack paymentId={p.id} teamId={p.team_id} amountPaise={p.amount_paise} />
                  )}
                  {p.direction === "in" && p.method !== "write_off" && (
                    <Link href={`/report?payment=${p.id}`} prefetch={false} className="text-xs font-semibold text-muted underline underline-offset-2">Report a problem</Link>
                  )}
                </div>
                <div className="text-right">
                  <p className="numerals font-semibold">{formatRupees(p.amount_paise)}</p>
                  <Chip tone={paymentStatus(p).tone}>{paymentStatus(p).label}</Chip>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PageMain>
    </>
  );
}
