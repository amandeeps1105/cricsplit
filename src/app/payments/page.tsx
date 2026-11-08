import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState, HeroCard, HeroHeader, SectionTitle, TeamBadge } from "@/components/kit";
import { ChevronIcon } from "@/components/icons";
import { TabBar } from "@/components/TabBar";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyTeams, type Payment } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments" };

const STATUS = {
  claimed: { label: "Waiting", tone: "gold" },
  confirmed: { label: "Confirmed", tone: "green" },
  rejected: { label: "Not confirmed", tone: "red" },
} as const;

export default async function PaymentsTab() {
  const supabase = await createClient();
  const [{ me, teams, managed }, { data: dues }, { data: pays }] = await Promise.all([
    getMyTeams(supabase),
    supabase.rpc("player_dues"),
    supabase
      .from("payments")
      .select("id, team_id, player_id, amount_paise, direction, method, utr, note, status, paid_at, rejected_reason")
      .order("paid_at", { ascending: false })
      .limit(60),
  ]);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const collects = new Set(teams.filter((t) => (t.treasurer_id ?? t.captain_id) === me).map((t) => t.id));
  const rows = ((dues ?? []) as { team_id: string; team_name: string; net_paise: number; pending_claims_paise: number }[]).map((d) => ({
    ...d,
    owe: collects.has(d.team_id) ? 0 : Math.max(0, Number(d.net_paise) - Number(d.pending_claims_paise)),
    pending: Number(d.pending_claims_paise),
  }));
  const owing = rows.filter((r) => r.owe > 0);
  const owe = owing.reduce((s, r) => s + r.owe, 0);
  const payments = ((pays ?? []) as (Payment & { team_id: string })[]).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) }));
  const mine = payments.filter((p) => p.player_id === me).slice(0, 15);
  const managedIds = new Set(managed.map((t) => t.id));
  const toConfirm = new Map<string, number>();
  for (const p of payments) {
    if (p.status === "claimed" && managedIds.has(p.team_id)) toConfirm.set(p.team_id, (toConfirm.get(p.team_id) ?? 0) + 1);
  }

  return (
    <>
      <HeroHeader title="Payments" eyebrow="Pay and get paid" />
      <main className={ui.pageHero}>
        <HeroCard>
          <p className="text-sm font-semibold capitalize text-muted">{owe > 0 ? "Left to pay" : "Nothing left to pay"}</p>
          <p className={`numerals text-[2.6rem] font-extrabold leading-tight ${owe > 0 ? "text-ball" : "text-turf-deep"}`}>{formatRupees(owe)}</p>
          {owing.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {owing.map((r) => (
                <li key={r.team_id}>
                  <Link href={`/teams/${r.team_id}/pay`}
                    className="flex items-center gap-3 rounded-2xl bg-ball px-4 py-3 text-white shadow-[0_10px_20px_-12px_rgb(226_59_46/0.9)] active:scale-[0.99]">
                    <span className="flex-1 font-bold">Pay {r.team_name}</span>
                    <span className="numerals text-lg font-extrabold">{formatRupees(r.owe)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm font-semibold text-turf-deep">You're all paid up.</p>
          )}
        </HeroCard>

        {managed.length > 0 && (
          <>
            <SectionTitle>Teams you collect for</SectionTitle>
            <ul className="space-y-2.5">
              {managed.map((t) => (
                <li key={t.id}>
                  <Link href={`/teams/${t.id}/payments`}
                    className="flex items-center gap-3 rounded-[1.25rem] bg-white px-4 py-3.5 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)] active:scale-[0.99]">
                    <TeamBadge name={t.name} size={40} logoUrl={t.logo_url} />
                    <span className="flex-1 font-bold">{t.name}</span>
                    {toConfirm.get(t.id) ? (
                      <span className="numerals rounded-full bg-ball px-2.5 py-0.5 text-sm font-bold text-white">{toConfirm.get(t.id)} to confirm</span>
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
        {mine.length === 0 ? (
          <EmptyState title="No payments yet">When you pay your team, it shows up here.</EmptyState>
        ) : (
          <ul className={`${ui.card} divide-y divide-line`}>
            {mine.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name.get(p.team_id) ?? "Team"}</p>
                  <p className="text-xs text-muted">
                    {p.direction === "out" ? "Paid back to you" : p.method === "cash" ? "Cash" : p.method === "write_off" ? "Written off" : "UPI"}, {shortDateTime(p.paid_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="numerals font-extrabold">{formatRupees(p.amount_paise)}</p>
                  <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <TabBar canCreateMatch={managed.length > 0} />
    </>
  );
}
