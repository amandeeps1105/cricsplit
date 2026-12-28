import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime } from "@/lib/format";
import { dedupeActivity, getAdminActivity } from "@/lib/admin";
import { describeActivity } from "@/lib/admin-activity";
import { AdminPage } from "../frames";
import { OnlyTeam, PER_PAGE, Pager, ago, pageOf, withParams } from "../kit";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Activity | Admin" };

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
  const shown = dedupeActivity(rows);
  const items = shown.map((r) => ({ id: r.id, at: r.created_at, who: r.actor_name, teamId: r.team_id, teamName: r.team_name, ...describeActivity(r) }));
  const teamName = team ? items[0]?.teamName ?? "This team" : null;

  mustAnswer();
  return (
    <AdminPage line="Every change, newest first" title="Activity">
      {teamName && <div className="mb-4"><OnlyTeam name={teamName} href="/admin/activity" /></div>}

      {items.length === 0 ? (
        <EmptyState title="Nothing yet">Changes to teams, matches and payments show up here.</EmptyState>
      ) : (
        <>
          <ol className={`${ui.card} divide-y divide-line px-[1.125rem]`} aria-label="Activity"><Steady>
            {items.map((a) => (
              <li key={a.id} className="flex gap-3 py-3.5">
                <span aria-hidden className={`mt-[0.4375rem] h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.tone]}`} />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{a.text}</p>
                  <p className="break-words text-sm text-muted">
                    {a.who}
                    {a.teamName && !team && (
                      <>
                        {" in "}
                        <Link href={withParams("/admin/activity", {}, { team: a.teamId ?? undefined })} className="font-semibold text-ink underline decoration-ink/25 underline-offset-4">
                          {a.teamName}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <time dateTime={a.at} title={shortDateTime(a.at)} className="shrink-0 pt-0.5 text-[13px] text-muted">{ago(a.at)}</time>
              </li>
            ))}
          </Steady></ol>
          <Pager total={total} page={page} perPage={PER_PAGE} hrefFor={(n) => withParams("/admin/activity", keep, { page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </AdminPage>
  );
}
