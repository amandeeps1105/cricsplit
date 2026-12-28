import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { EmptyState } from "@/components/kit";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ReportSteps } from "@/components/ReportSteps";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { withdrawReport } from "@/lib/actions/reports";
import { REPORT_SENT, type ReportMatches, type ReportStatus, type ReportTarget } from "@shared/reports";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your reports" };

interface MyReport {
  id: string; kind: "report" | "dispute"; target_kind: ReportTarget; reason: string; note: string | null;
  status: ReportStatus; resolution: string | null; created_at: string; closed_at: string | null; label: string | null;
}

const waiting = (r: MyReport) => r.status === "open" || r.status === "looking";

/** The reports and disputes you sent, and what came of them (security round 3b). */
export default async function MyReportsPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  const supabase = await createClient();
  const { data: me } = await supabase.rpc("me");
  if (!me) mustAnswer();
  if (!me) redirect("/login");
  const [{ data }, { data: matchData }] = await Promise.all([supabase.rpc("my_reports"), supabase.rpc("report_matches")]);
  const matches = new Map(((matchData ?? []) as ReportMatches[]).map((m) => [m.report_id, m]));
  // Still being checked first, then the decided ones; newest first in each.
  const reports = ((data ?? []) as MyReport[]).sort((a, b) => Number(waiting(b)) - Number(waiting(a)));

  mustAnswer();
  return (
    <PlainPage back="/profile" label="Your account" title="Your Reports">
      {sent && <p className={`${ui.success} mb-4`} role="status">{REPORT_SENT}</p>}
      {reports.length === 0 ? (
        <EmptyState title="Nothing reported">To report a problem, open the payment, match or player and tap Report a problem.</EmptyState>
      ) : (
        <>
        <p className={`${ui.hint} mb-3`}>Problems you reported to CricSplit</p>
        <ul className="space-y-3" aria-label="Your reports"><Steady>
          {reports.map((r) => (
            <li key={r.id} className={`${ui.card} p-[1.125rem]`} data-report={r.id}>
              <ReportSteps who="You" dispute={r.kind === "dispute"} report={r} more={matches.get(r.id)} own />
              {waiting(r) && (
                <ActionForm action={withdrawReport} className="pl-8 pt-3" success="Taken back.">
                  <input type="hidden" name="id" value={r.id} />
                  <ConfirmSubmit label="Take it back" confirmLabel="Take it back" question="Sure?" />
                </ActionForm>
              )}
            </li>
          ))}
        </Steady></ul>
        </>
      )}
      <PageNote>
        A money problem (a dispute) never changes any amount by itself. If something needs fixing, the captain fixes it with an adjustment.
      </PageNote>
    </PlainPage>
  );
}
