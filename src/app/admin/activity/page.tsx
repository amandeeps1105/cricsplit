import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime } from "@/lib/format";
import { getAdminActivity } from "@/lib/admin";
import { describeActivity } from "@/lib/admin-activity";
import { PER_PAGE, Pager, ago, pageOf, withParams } from "../kit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Activity · Admin" };

type Params = { team?: string; page?: string };
const UUID = /^[0-9a-f-]{36}$/i;
const DOT = { neutral: "bg-line", green: "bg-turf-bright", gold: "bg-[#e7b43c]", red: "bg-ball" } as const;

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const team = params.team && UUID.test(params.team) ? params.team : undefined;
  const page = pageOf(params.page);
  const keep = { team, page: page > 1 ? String(page) : undefined };
  const { rows, total } = await getAdminActivity(supabase, { team, page, perPage: PER_PAGE });
  // Only plain sentences go to the browser, never the stored before/after data.
  // An admin fix is logged twice (the admin entry and the automatic one); show it once.
  const shown = rows.filter((r, i) => {
    const prev = rows[i - 1];
    return !(prev && prev.action.startsWith("admin_") && !r.action.startsWith("admin_") && prev.actor_name === r.actor_name
      && prev.team_id === r.team_id && Math.abs(Date.parse(prev.created_at) - Date.parse(r.created_at)) < 5000);
  });
  const items = shown.map((r) => ({ id: r.id, at: r.created_at, who: r.actor_name, teamId: r.team_id, teamName: r.team_name, ...describeActivity(r) }));
  const teamName = team ? items[0]?.teamName ?? "This team" : null;

  return (
    <>
      <h2 className="sr-only">Activity</h2>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={ui.hint}>Every change anyone made, newest first.</p>
        {teamName && (
          <Link href="/admin/activity" aria-label={`Show every team, not just ${teamName}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-3 py-1.5 text-sm font-semibold text-gold-ink">
            {teamName}
            <span aria-hidden className="text-base leading-none">×</span>
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-4"><EmptyState title="Nothing yet">Changes to teams, matches and payments show up here.</EmptyState></div>
      ) : (
        <>
          <ol className={`${ui.card} mt-3 divide-y divide-line`} aria-label="Activity">
            {items.map((a) => (
              <li key={a.id} className="flex gap-3 px-4 py-3">
                <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.tone]}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{a.text}</p>
                  <p className="truncate text-xs text-muted">
                    {a.who}
                    {a.teamName && !team && (
                      <>
                        {" in "}
                        <Link href={withParams("/admin/activity", {}, { team: a.teamId ?? undefined })} className="font-semibold text-pitch hover:underline">
                          {a.teamName}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <time dateTime={a.at} title={shortDateTime(a.at)} className="shrink-0 text-xs text-muted">{ago(a.at)}</time>
              </li>
            ))}
          </ol>
          <Pager total={total} page={page} perPage={PER_PAGE} hrefFor={(n) => withParams("/admin/activity", keep, { page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </>
  );
}
