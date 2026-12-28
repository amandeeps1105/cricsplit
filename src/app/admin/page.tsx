import type { Metadata } from "next";
import Link from "next/link";
import { AlertIcon, ChevronIcon, ClockIcon, DocIcon, PaidIcon, PeopleIcon, TrashIcon } from "@/components/icons";
import { Board } from "@/components/GroundHead";
import { Chip, EmptyState, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { getAdminAttention, getAdminOverview, type AdminAttention } from "@/lib/admin";
import { formatRupees } from "@/lib/money/split";
import { createClient } from "@/lib/supabase/server";
import { adminCheck } from "./check";
import { AdminGround } from "./frames";
import { Fig, LinkRow, Tile, ago } from "./kit";
import { WeeklyChart, type WeekRow } from "./WeeklyChart";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin" };

type Attention = Omit<AdminAttention, "kind"> & { kind: AdminAttention["kind"] | "team_request" };

const KIND: Record<Attention["kind"], { chip: string; tone: "gold" | "red" | "neutral"; icon: React.ReactNode }> = {
  review: { chip: "In Review", tone: "gold", icon: <ClockIcon size={20} /> },
  captain: { chip: "Captain", tone: "red", icon: <PeopleIcon size={20} /> },
  draft: { chip: "Old draft", tone: "neutral", icon: <DocIcon size={20} /> },
  deletion: { chip: "Deletion", tone: "neutral", icon: <TrashIcon size={20} /> },
  question: { chip: "Questioned", tone: "red", icon: <AlertIcon size={20} /> },
  report: { chip: "Report", tone: "red", icon: <AlertIcon size={20} /> },
  team_request: { chip: "Team request", tone: "gold", icon: <PeopleIcon size={20} /> },
};
const TILE_TONE = { red: "!bg-ball-soft !text-owe", gold: "!bg-gold-soft !text-gold-ink", neutral: "" } as const;

function attentionHref(a: Attention) {
  switch (a.kind) {
    case "review": return `/teams/${a.team_id}/payments`;
    case "captain": return `/admin/teams?team=${a.ref_id}`;
    case "draft": return `/matches/${a.ref_id}`;
    case "deletion": return `/admin/players?filter=deletion_pending&q=${a.ref_id}`;
    case "question": return `/matches/${a.ref_id}`;
    case "report": return "/admin/reports";
    case "team_request": return "/admin/team-requests";
  }
}

const time = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const [check, o, others, { data: asking }, { data: weekRows }, { data: reports }, { data: logins }, { data: announcements }, { data: totals }] = await Promise.all([
    adminCheck(), getAdminOverview(supabase), getAdminAttention(supabase), supabase.rpc("admin_team_requests", { p_filter: "open" }),
    supabase.rpc("admin_weekly_money", { p_weeks: 12 }), supabase.rpc("admin_reports", { p_filter: "open" }), supabase.rpc("admin_contact_changes"),
    supabase.rpc("admin_announcements"), supabase.rpc("admin_message_totals", { p_days: 30 }),
  ]);
  // The layout shows the lock screen instead of this page when Admin is locked.
  if (!check.fresh_until || !check.email_ok) return null;
  const line = `Unlocked until ${time(check.fresh_until)}`;
  if (!o) return <AdminGround line={line}><EmptyState title="Couldn't load the numbers">Refresh the page to try again.</EmptyState></AdminGround>;

  // Requests to start a team come on their own, not from admin_attention(): phones with an older app don't know this kind.
  const requests = ((asking ?? []) as { id: string; team_name: string; full_name: string; city: string; asked_at: string }[]).map((r) => (
    { kind: "team_request" as const, title: `Wants to start ${r.team_name}`, detail: `${r.full_name}, ${r.city}`, team_id: null, ref_id: r.id, since: r.asked_at }));
  const attention: Attention[] = [...requests, ...others];
  const weeks = ((weekRows ?? []) as WeekRow[]).map((w) => ({ ...w, collected_paise: Number(w.collected_paise), dues_paise: Number(w.dues_paise) }));
  const count = (rows: unknown) => String(Array.isArray(rows) ? rows.length : 0);
  const showing = ((announcements ?? []) as { title: string; showing: boolean }[]).find((a) => a.showing);
  const sent = Number(((totals ?? []) as { sent: number }[])[0]?.sent ?? 0);
  const collectedShare = o.costs_paise > 0 ? Math.min(100, Math.round((o.collected_paise / o.costs_paise) * 100)) : 0;

  mustAnswer();
  return (
    <AdminGround line={line} strip={
      <Board facts={[
        { label: "Active This Week", value: `${o.active_players_7d} of ${o.players_registered}`, href: "/admin/players?filter=registered" },
        { label: "Still Owed", value: formatRupees(o.outstanding_paise), href: "/admin/players?filter=owes" },
        { label: "In Review", value: o.in_review > 0 ? o.in_review : "None" },
      ]} />
    }>
      {attention.length === 0 ? (
        <section aria-label="Needs attention" className={`${ui.card} flex items-center gap-3.5 p-[1.125rem]`}><Steady>
          <PaidIcon size={26} className="shrink-0 text-pitch" />
          <div>
            <h2 className="font-semibold">All Clear</h2>
            <p className="text-sm text-muted">Nothing needs you right now. Old payments, old drafts, team requests, captains who can&apos;t log in and deletions show up here.</p>
          </div>
        </Steady></section>
      ) : (
        <section><Steady>
          <div className="mb-[0.6875rem] flex items-baseline justify-between gap-3">
            <h2 className={ui.h2}>Needs Attention</h2>
            <Chip tone="gold">{attention.length}</Chip>
          </div>
          <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
            {attention.map((a) => {
              const k = KIND[a.kind];
              return (
                <li key={`${a.kind}-${a.ref_id}`}>
                  <Link href={attentionHref(a)} className="flex items-center gap-3 py-3.5 transition active:opacity-70">
                    <span aria-hidden className={`icon-tile ${TILE_TONE[k.tone]}`}>{k.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold">{a.title}</span>
                      <span className="block break-words text-sm text-muted">{a.detail}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-2"><Chip tone={k.tone}>{k.chip}</Chip><span className="text-[13px] text-muted">{ago(a.since)}</span></span>
                    </span>
                    <ChevronIcon size={18} className="shrink-0 text-muted" />
                  </Link>
                </li>
              );
            })}
          </Steady></ul>
        </Steady></section>
      )}

      <nav aria-label="Admin sections" className="mt-3.5 grid grid-cols-3 gap-2.5"><Steady>
        <Tile label="Players" value={String(o.players_registered + o.players_not_registered)} href="/admin/players"
          sub={<>{o.players_registered} verified, {o.new_players_7d} new</>} />
        <Tile label="Teams" value={String(o.teams_active)} href="/admin/teams" sub={o.teams_closed ? `${o.teams_closed} closed` : "None closed"} />
        <Tile label="Matches" value={String(o.matches_finalized + o.matches_draft)} href="/admin/matches"
          sub={<>{o.matches_draft} draft{o.matches_draft === 1 ? "" : "s"}, {o.matches_7d} this week</>} />
        <Tile label="Reports" value={count(reports)} href="/admin/reports" sub="To look at" />
        <Tile label="Team Requests" value={String(requests.length)} href="/admin/team-requests" sub="To answer" />
        <Tile label="Login Changes" value={count(logins)} href="/admin/logins" sub="30 days" />
      </Steady></nav>

      <SectionTitle>Money</SectionTitle>
      <section aria-label="Money" className={`${ui.card} p-[1.125rem]`}><Steady>
        <dl className={`mb-4 grid gap-x-2 gap-y-3 ${o.in_review > 0 ? "grid-cols-2" : "grid-cols-3"}`}><Steady>
          <Fig label="Match Costs" value={formatRupees(o.costs_paise)} />
          <Fig label="Collected" value={formatRupees(o.collected_paise)} sub={`${collectedShare}% of costs`} />
          <Fig label="Still Owed" value={formatRupees(o.outstanding_paise)} tone={o.outstanding_paise > 0 ? "owe" : undefined} />
          {o.in_review > 0 && <Fig label="In Review" value={formatRupees(o.in_review_paise)} sub={`${o.in_review} payment${o.in_review === 1 ? "" : "s"}`} tone="gold" />}
        </Steady></dl>
        <WeeklyChart rows={weeks} />
      </Steady></section>

      <SectionTitle><span className="normal-case">Run the App</span></SectionTitle>
      <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
        <LinkRow href="/admin/switches" title="App Switches" hint="Switches, player limit, app versions, speed and tools" />
        <LinkRow href="/admin/announcements" title="Announcements" hint={showing ? `Showing: ${showing.title}` : "None showing"} />
        <LinkRow href="/admin/messages" title="WhatsApp Messages" hint={`${sent} sent in 30 days`} />
        <LinkRow href="/admin/activity" title="Activity" hint="Every change, newest first" />
      </Steady></ul>
    </AdminGround>
  );
}
