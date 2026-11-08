import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/Brand";
import { BoardFigure, Chip, EmptyState, Scoreboard, SectionTitle } from "@/components/kit";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile";
import { formatRupees } from "@/lib/money/split";
import { MIN_DUES_FOR_SCORE, TIER_LABELS } from "@/lib/money/payScore";
import { signOut } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My dashboard" };

interface TeamDues {
  team_id: string;
  team_name: string;
  member_status: "active" | "removed";
  balance_paise: number;
  net_paise: number;
  pending_claims_paise: number;
}

const TIER_TONE = { excellent: "green", good: "green", fair: "gold", poor: "red" } as const;

export default async function DashboardPage() {
  const supabase = await createClient();
  const [profile, { data }, { data: teamRows }] = await Promise.all([
    getMyProfile(supabase),
    supabase.rpc("player_dues"),
    supabase.from("teams").select("id, captain_id, treasurer_id"),
  ]);
  if (!profile) redirect("/login");
  if (!profile.history_consent_at) redirect("/welcome");
  const teamInfo = (teamRows ?? []) as { id: string; captain_id: string; treasurer_id: string | null }[];
  const roles = new Map(
    teamInfo.map((t) => [t.id, t.captain_id === profile.id ? "Captain" : t.treasurer_id === profile.id ? "Treasurer" : null]),
  );
  // If I collect a team's money, a positive position is money I'm holding, not a debt.
  const collects = new Set(teamInfo.filter((t) => (t.treasurer_id ?? t.captain_id) === profile.id).map((t) => t.id));
  const teams = ((data ?? []) as TeamDues[]).map((t) => {
    const net = Number(t.net_paise);
    const mine = collects.has(t.team_id);
    return {
      ...t,
      balance_paise: mine ? Math.min(0, net) : net,
      holding_paise: mine ? Math.max(0, net) : 0,
      pending_claims_paise: Number(t.pending_claims_paise),
    };
  });
  const owed = teams.reduce((s, t) => s + Math.max(0, t.balance_paise), 0);
  const owedToMe = teams.reduce((s, t) => s + Math.max(0, -t.balance_paise), 0);
  const active = teams.filter((t) => t.member_status === "active");
  const former = teams.filter((t) => t.member_status === "removed");
  const rated = profile.pay_score !== null && profile.pay_tier !== null;

  return (
    <main className={ui.page}>
      <header className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandMark size={34} />
          <div>
            <p className="text-sm text-muted">Welcome back</p>
            <p className="font-display text-2xl font-bold leading-none">{profile.full_name.split(" ")[0]}</p>
          </div>
        </div>
        <form action={signOut}>
          <button className="rounded-full px-3 py-2 text-sm font-semibold text-muted transition hover:bg-turf hover:text-ink">
            Log out
          </button>
        </form>
      </header>

      <Scoreboard className="animate-rise">
        <div className="flex items-end justify-between gap-4">
          <BoardFigure label={owed > 0 ? "You owe" : "You owe nothing"} value={formatRupees(owed)} tone={owed > 0 ? "white" : "bail"} />
          <div className="text-right">
            <p className="text-[13px] font-medium text-board-text">Pay Score</p>
            {rated ? (
              <p className="numerals text-[1.85rem] font-extrabold leading-[0.95] text-bail">{profile.pay_score}</p>
            ) : (
              <p className="numerals text-[1.85rem] font-extrabold leading-[0.95] text-white/70">
                {Math.min(profile.dues_count, MIN_DUES_FOR_SCORE)}/{MIN_DUES_FOR_SCORE}
              </p>
            )}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-board-line pt-3 text-sm text-board-text">
          <span>
            {owedToMe > 0
              ? `Your teams owe you ${formatRupees(owedToMe)}`
              : owed > 0
                ? `Across ${teams.filter((t) => t.balance_paise > 0).length} team${teams.filter((t) => t.balance_paise > 0).length === 1 ? "" : "s"}`
                : "All square across your teams"}
          </span>
          <span className="font-semibold text-white">
            {rated ? TIER_LABELS[profile.pay_tier!] : `Rated after ${MIN_DUES_FOR_SCORE} matches`}
          </span>
        </div>
      </Scoreboard>

      <SectionTitle
        action={
          <Link href="/teams/new" className={ui.buttonSmall}>
            <PlusIcon size={16} /> New team
          </Link>
        }
      >
        My teams
      </SectionTitle>

      {active.length === 0 ? (
        <EmptyState title="No teams yet">
          Captains: create your team and add your squad. Players: your team appears here once your captain adds this
          number.
        </EmptyState>
      ) : (
        <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
          {active.map((t) => (
            <li key={t.team_id}>
              <Link href={`/teams/${t.team_id}`} className="flex items-center gap-3 px-4 py-4 transition hover:bg-turf/50 active:bg-turf">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{t.team_name}</p>
                  <div className="mt-1 flex gap-1.5">
                    {roles.get(t.team_id) && <Chip tone="gold">{roles.get(t.team_id)}</Chip>}
                    {t.pending_claims_paise > 0 && <Chip>{formatRupees(t.pending_claims_paise)} awaiting confirmation</Chip>}
                  </div>
                </div>
                <Balance paise={t.balance_paise} holding={t.holding_paise} />
                <ChevronIcon size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {former.length > 0 && (
        <>
          <SectionTitle>Former teams</SectionTitle>
          <ul className={`${ui.card} divide-y divide-line overflow-hidden`}>
            {former.map((t) => (
              <li key={t.team_id} className="flex items-center gap-3 px-4 py-3.5">
                <p className="min-w-0 flex-1 truncate text-muted">{t.team_name}</p>
                <Balance paise={t.balance_paise} holding={t.holding_paise} />
              </li>
            ))}
          </ul>
        </>
      )}

      {rated && (
        <p className="mt-6 text-center text-sm text-muted">
          Your Pay Score is <Chip tone={TIER_TONE[profile.pay_tier!]}>{TIER_LABELS[profile.pay_tier!]}</Chip>. Pay within a
          day of each match to keep it high.
        </p>
      )}
    </main>
  );
}

function Balance({ paise, holding = 0 }: { paise: number; holding?: number }) {
  if (holding > 0) return <span className="text-right text-sm font-semibold text-ink">Holding {formatRupees(holding)}</span>;
  if (paise > 0) return <span className="numerals text-xl font-bold text-ball">{formatRupees(paise)}</span>;
  if (paise < 0) return <span className="text-right text-sm font-semibold text-outfield">Owes you {formatRupees(-paise)}</span>;
  return <span className="text-sm font-semibold text-outfield">Settled</span>;
}
