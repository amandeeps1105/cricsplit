import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { UpdatesFrame } from "../notifications/UpdatesFrame";
import { ActivityList, type ActivityRow } from "../dashboard/Activity";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Activity" };

const PER_PAGE = 30;

/**
 * The full Activity history (owner, 9 Dec 2026): Home's "See all". Your shares, payments, approvals,
 * waivers and reductions, newest first, 30 at a time; "Show older" pages back with ?before=<time>.
 */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams;
  const from = before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_activity", { p_limit: PER_PAGE, p_waivers: true, p_before: from });
  const rows = ((data ?? []) as ActivityRow[]).map((r) => ({ ...r, amount_paise: Number(r.amount_paise) }));
  const last = rows[rows.length - 1];
  mustAnswer();
  return (
    <UpdatesFrame tab="activity" back={from ? "/activity" : "/dashboard"}>
        {rows.length === 0 ? (
          <EmptyState title={from ? "Nothing older" : "No activity yet"}>
            {from ? "That's everything." : "Your match shares, payments and waivers show up here."}
          </EmptyState>
        ) : (
          <>
            <ActivityList rows={rows} />
            {rows.length === PER_PAGE && last && (
              <p className="mt-5 text-center">
                <Link href={`/activity?before=${encodeURIComponent(last.at)}`} className={ui.buttonSmall}>Show older</Link>
              </p>
            )}
          </>
        )}
    </UpdatesFrame>
  );
}
