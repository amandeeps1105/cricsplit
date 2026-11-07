import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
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
  pending_claims_paise: number;
}

const TIER_STYLES = {
  excellent: "bg-emerald-100 text-emerald-900",
  good: "bg-sky-100 text-sky-900",
  fair: "bg-amber-100 text-amber-900",
  poor: "bg-red-100 text-red-900",
} as const;

export default async function DashboardPage() {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect("/login");
  if (!profile.history_consent_at) redirect("/welcome");

  const { data } = await supabase.rpc("player_dues");
  const teams = (data ?? []) as TeamDues[];
  const owed = teams.reduce((sum, t) => sum + Math.max(0, Number(t.balance_paise)), 0);
  const firstName = profile.full_name.split(" ")[0];

  return (
    <main className={ui.page}>
      <div className={`${ui.shell} space-y-5`}>
        <header className="flex items-center justify-between">
          <Brand href="/dashboard" />
          <form action={signOut}>
            <button className="text-sm font-medium text-muted hover:text-ink">Log out</button>
          </form>
        </header>

        <h1 className={ui.h1}>Hi {firstName}</h1>

        <section className={`${ui.card} space-y-1`}>
          <p className={ui.hint}>You owe across all teams</p>
          <p className={`text-3xl font-bold ${owed > 0 ? "text-ball" : "text-pitch-700"}`}>{formatRupees(owed)}</p>
          {owed === 0 && <p className="text-sm text-pitch-700">All settled.</p>}
        </section>

        <section className={`${ui.card} flex items-center justify-between gap-4`}>
          <div>
            <p className={ui.hint}>Pay Score</p>
            {profile.pay_score !== null && profile.pay_tier ? (
              <p className="text-3xl font-bold">{profile.pay_score}</p>
            ) : (
              <p className="text-lg font-semibold">
                Unrated · {Math.min(profile.dues_count, MIN_DUES_FOR_SCORE)}/{MIN_DUES_FOR_SCORE} matches
              </p>
            )}
          </div>
          {profile.pay_tier && (
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TIER_STYLES[profile.pay_tier]}`}>
              {TIER_LABELS[profile.pay_tier]}
            </span>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">My teams</h2>
          {teams.length === 0 ? (
            <div className={`${ui.card} text-sm text-muted`}>
              You're not in a team yet. When your captain adds you with this number, the team will show up here.
            </div>
          ) : (
            <ul className={`${ui.card} divide-y divide-line p-0`}>
              {teams.map((t) => (
                <li key={t.team_id} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="font-medium">{t.team_name}</p>
                    {t.member_status === "removed" && <p className="text-xs text-muted">Former member</p>}
                  </div>
                  <div className="text-right">
                    <p className={`font-semibold ${Number(t.balance_paise) > 0 ? "text-ball" : "text-pitch-700"}`}>
                      {Number(t.balance_paise) > 0
                        ? formatRupees(Number(t.balance_paise))
                        : Number(t.balance_paise) < 0
                          ? `Team owes you ${formatRupees(-Number(t.balance_paise))}`
                          : "Settled"}
                    </p>
                    {Number(t.pending_claims_paise) > 0 && (
                      <p className="text-xs text-muted">{formatRupees(Number(t.pending_claims_paise))} awaiting confirmation</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
