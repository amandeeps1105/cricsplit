import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, EmptyState, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { adminRefreshGrades } from "@/lib/actions/admin";
import { getAdminAttention, getAdminOverview, type AdminAttention } from "@/lib/admin";
import { StatCard, ago } from "./kit";
import { WeeklyChart, type WeekRow } from "./WeeklyChart";
import { HeroAmount } from "@/components/kit";
import { AlertIcon, ClockIcon, DocIcon, PeopleIcon, TrashIcon } from "@/components/icons";
import { TestErrorButtons } from "./TestErrorButtons";
import { AppSwitches } from "./AppSwitches";
import { AppVersions, type AppVersionRow } from "./AppVersions";
import { getCreationAccess } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin" };

const KIND: Record<AdminAttention["kind"], { chip: string; tone: "gold" | "red" | "neutral"; action: string }> = {
  review: { chip: "In Review", tone: "gold", action: "Open payments" },
  captain: { chip: "Captain", tone: "red", action: "Fix team" },
  draft: { chip: "Old draft", tone: "neutral", action: "Open match" },
  deletion: { chip: "Deletion", tone: "neutral", action: "Open player" },
  question: { chip: "Questioned", tone: "red", action: "Open match" },
};

function attentionHref(a: AdminAttention) {
  switch (a.kind) {
    case "review": return `/teams/${a.team_id}/payments`;
    case "captain": return `/admin/teams?team=${a.ref_id}`;
    case "draft": return `/matches/${a.ref_id}`;
    case "deletion": return `/admin/players?filter=deletion_pending&q=${a.ref_id}`;
    case "question": return `/matches/${a.ref_id}`;
  }
}

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const [o, attention, access, { data: speedRows }, { data: weekRows }, { data: versionRows }] = await Promise.all([
    getAdminOverview(supabase), getAdminAttention(supabase), getCreationAccess(supabase), supabase.rpc("admin_nav_timings"),
    // The chart on the dark card: money per week (empty until the database has it).
    supabase.rpc("admin_weekly_money", { p_weeks: 12 }),
    supabase.from("app_config").select("platform, min_supported_version, latest_version, update_message, update_url"),
  ]);
  const weeks = ((weekRows ?? []) as WeekRow[]).map((w) => ({ ...w, collected_paise: Number(w.collected_paise), dues_paise: Number(w.dues_paise) }));
  const speed = (speedRows ?? []) as { route: string; taps: number; typical_ms: number; slow_ms: number }[];
  if (!o) return <EmptyState title="Couldn't load the numbers">Refresh the page to try again.</EmptyState>;

  const collectedShare = o.costs_paise > 0 ? Math.min(100, Math.round((o.collected_paise / o.costs_paise) * 100)) : 0;

  return (
    <>
      <h2 className="sr-only">Overview</h2>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Players registered" value={String(o.players_registered)} href="/admin/players?filter=registered"
          sub={<>{o.players_not_registered} not registered yet</>} />
        <StatCard label="Active this week" value={String(o.active_players_7d)}
          sub={<>{o.new_players_7d} new this week</>} />
        <StatCard label="Teams" value={String(o.teams_active)} href="/admin/teams"
          sub={o.teams_closed ? <>{o.teams_closed} closed</> : "None closed"} />
        <StatCard label="Matches completed" value={String(o.matches_finalized)} href="/admin/matches?status=finalized"
          sub={<>{o.matches_draft} draft{o.matches_draft === 1 ? "" : "s"}, {o.matches_7d} this week</>} />
      </div>

      {/* Money across every team, on the dark card */}
      <section aria-labelledby="money" className="obs mt-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="money" className="label-mono text-muted">Money</h3>
            <p className="mt-2 text-[2.4rem]"><HeroAmount paise={o.collected_paise} decimals={false} /></p>
            <p className="mt-1 text-[13px] text-muted">collected across every team</p>
          </div>
          <span className="obs-chip mt-1">{collectedShare}% collected</span>
        </div>
        <WeeklyChart rows={weeks} />
        <div className="obs-rule my-4" />
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Money label="Match costs" value={formatRupees(o.costs_paise)} />
          <Money label="Collected" value={formatRupees(o.collected_paise)} />
          <Money label="Still owed" value={formatRupees(o.outstanding_paise)} tone={o.outstanding_paise > 0 ? "owe" : undefined} />
          <Money label="In Review" value={formatRupees(o.in_review_paise)} sub={`${o.in_review} payment${o.in_review === 1 ? "" : "s"}`}
            tone={o.in_review > 0 ? "gold" : undefined} />
        </dl>
      </section>

      <SectionTitle action={attention.length > 0 ? <Chip tone="gold">{attention.length}</Chip> : undefined}>Needs attention</SectionTitle>
      {attention.length === 0 ? (
        <EmptyState title="All clear">Old payments In Review, old drafts, captains who can&apos;t log in and pending deletions show up here.</EmptyState>
      ) : (
        <ul className={`${ui.card} divide-y divide-line`}>
          {attention.map((a) => {
            const k = KIND[a.kind];
            return (
              <li key={`${a.kind}-${a.ref_id}`}>
                <Link href={attentionHref(a)} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-wash">
                  <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                    k.tone === "red" ? "bg-ball-soft text-owe" : k.tone === "gold" ? "bg-gold-soft text-gold-ink" : "bg-wash text-ink"}`}>
                    {a.kind === "review" ? <ClockIcon size={19} /> : a.kind === "captain" ? <PeopleIcon size={19} />
                      : a.kind === "draft" ? <DocIcon size={19} /> : a.kind === "deletion" ? <TrashIcon size={19} /> : <AlertIcon size={19} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone={k.tone}>{k.chip}</Chip>
                      <span className="text-xs text-muted">{ago(a.since)}</span>
                    </div>
                    <p className="mt-1 font-semibold">{a.title}</p>
                    <p className="truncate text-sm text-muted">{a.detail}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold capitalize text-ink underline decoration-ink/25 underline-offset-4">{k.action}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <SectionTitle>App switches</SectionTitle>
      <AppSwitches teamsOpen={access.teamsOpen} matchesOpen={access.matchesOpen} signupsOpen={access.signupsOpen} />

      <SectionTitle>Mobile app versions</SectionTitle>
      <AppVersions rows={(versionRows ?? []) as AppVersionRow[]} />

      <SectionTitle>Speed on your phone</SectionTitle>
      <section aria-label="Speed on your phone" className={`${ui.card} p-4`}>
        <p className="text-sm text-muted">
          How long your taps took in the last 7 days, until the screen&apos;s content was there. Only your own taps are timed.
          &ldquo;Opening the app&rdquo; is from tapping the Home Screen icon until Home is showing.
        </p>
        {speed.length === 0 ? (
          <p className="mt-3 text-sm font-semibold">No taps timed yet. Use the app for a bit, then look again.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="pb-1.5 font-semibold">Screen</th>
                <th className="pb-1.5 pl-3 text-right font-semibold">Taps</th>
                <th className="pb-1.5 pl-3 text-right font-semibold">Usually</th>
                <th className="pb-1.5 pl-3 text-right font-semibold">Slowest 1&nbsp;in&nbsp;10</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {speed.map((r) => (
                <tr key={r.route}>
                  <td className="py-1.5 pr-2">{SCREEN[r.route] ?? r.route}</td>
                  <td className="numerals py-1.5 pl-3 text-right text-muted">{r.taps}</td>
                  <td className="numerals py-1.5 pl-3 text-right font-semibold">{seconds(r.typical_ms)}</td>
                  <td className="numerals py-1.5 text-right text-muted">{seconds(r.slow_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <SectionTitle>Tools</SectionTitle>
      <ActionForm action={adminRefreshGrades} className={`${ui.card} flex flex-col items-start gap-3 p-4`} success="Form recalculated for everyone.">
        <p className="text-sm text-muted">Everyone&apos;s Form updates by itself. Use this after fixing data by hand.</p>
        <SubmitButton className={ui.buttonSmall} pending="Working…">Recalculate everyone&apos;s Form</SubmitButton>
      </ActionForm>
      <div className={`${ui.card} mt-2.5 flex flex-col items-start gap-3 p-4`}>
        <p className="text-sm text-muted">Error alerts: send a harmless test error and check it arrives in Sentry.</p>
        <TestErrorButtons />
      </div>
    </>
  );
}

const SCREEN: Record<string, string> = {
  "/dashboard": "Home", "/teams": "Teams", "/payments": "Payments", "/profile": "Profile",
  "/teams/[id]": "A team", "/teams/[id]/pay": "Pay", "/teams/[id]/players": "Team profile", "/teams/[id]/payments": "Team payments",
  "/matches/[id]": "A match", "/admin": "Admin", "/new": "New match (pick team)", "/teams/[id]/matches/new": "New match",
  "/open": "Opening the app (whole wait)", "/open/server": "Opening the app (server's part)",
  "/teams/new": "New team", "/matches/[id]/expenses/new": "Add a cost", "/admin/players": "Admin players", "/admin/teams": "Admin teams",
};
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function Money({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "owe" | "gold" }) {
  return (
    <div>
      <dt className="label-mono text-[10px] text-muted">{label}</dt>
      <dd className={`numerals text-lg font-semibold ${tone === "owe" ? "text-owe" : tone === "gold" ? "text-gold-ink" : ""}`}>{value}</dd>
      {sub && <dd className="text-xs text-muted">{sub}</dd>}
    </div>
  );
}
