import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Chip, EmptyState } from "@/components/kit";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { withdrawReport } from "@/lib/actions/reports";
import { shortDateTime } from "@/lib/format";
import { REPORT_SENT, REPORT_STATUS, reasonLabel, type ReportStatus, type ReportTarget } from "@shared/reports";
import { Steady } from "@/components/Steady";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your reports" };

interface MyReport {
  id: string; kind: "report" | "dispute"; target_kind: ReportTarget; reason: string; note: string | null;
  status: ReportStatus; resolution: string | null; created_at: string; closed_at: string | null; label: string | null;
}

/** The reports and disputes you sent, and what came of them (security round 3b). */
export default async function MyReportsPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  const supabase = await createClient();
  const { data: me } = await supabase.rpc("me");
  if (!me) redirect("/login");
  const { data } = await supabase.rpc("my_reports");
  const reports = (data ?? []) as MyReport[];

  return (
    <PlainPage back="/profile" label="Your account" title="Your Reports">
      {sent && <p className={`${ui.success} mb-4`} role="status">{REPORT_SENT}</p>}
      {reports.length === 0 ? (
        <EmptyState title="Nothing reported">To report a problem, open the payment, match or player and tap Report a problem.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Your reports"><Steady>
          {reports.map((r) => {
            const s = REPORT_STATUS[r.status];
            return (
              <li key={r.id} className={`${ui.card} space-y-1.5 p-[1.125rem]`} data-report={r.id}>
                <Chip tone={s.tone}>{s.label}</Chip>
                <p className="break-words font-semibold">{r.kind === "dispute" ? "Dispute" : "Report"}: {reasonLabel(r.target_kind, r.reason)}</p>
                <p className="break-words text-sm text-muted">{r.label ?? "Removed"}. Sent {shortDateTime(r.created_at)}.</p>
                {r.note && <p className="break-words text-[15px]">&ldquo;{r.note}&rdquo;</p>}
                {r.resolution && <p className="break-words text-[15px]"><span className="font-semibold">CricSplit:</span> {r.resolution}</p>}
                {(r.status === "open" || r.status === "looking") && (
                  <ActionForm action={withdrawReport} className="pt-1.5" success="Taken back.">
                    <input type="hidden" name="id" value={r.id} />
                    <ConfirmSubmit label="Take it back" confirmLabel="Take it back" question="Sure?" />
                  </ActionForm>
                )}
              </li>
            );
          })}
        </Steady></ul>
      )}
      <PageNote>
        A money problem (a dispute) never changes any amount by itself. If something needs fixing, the captain fixes it with an adjustment.
      </PageNote>
    </PlainPage>
  );
}
