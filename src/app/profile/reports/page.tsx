import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Chip, EmptyState, HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { withdrawReport } from "@/lib/actions/reports";
import { shortDateTime } from "@/lib/format";
import { REPORT_SENT, REPORT_STATUS, reasonLabel, type ReportStatus, type ReportTarget } from "@shared/reports";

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
    <>
      <HeroHeader back="/profile" eyebrow="Your account" title="Your reports" />
      <main className={ui.pageHero}>
        <div className="relative z-10 -mt-20 space-y-3">
          {sent && <p className={ui.success} role="status">{REPORT_SENT}</p>}
          {reports.length === 0 ? (
            <div className={ui.card}><EmptyState title="Nothing reported">To report a problem, open the payment, match or player and tap Report a problem.</EmptyState></div>
          ) : (
            <ul className={`${ui.card} divide-y divide-line`} aria-label="Your reports">
              {reports.map((r) => {
                const s = REPORT_STATUS[r.status];
                return (
                  <li key={r.id} className="space-y-1 px-4 py-3.5" data-report={r.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{r.kind === "dispute" ? "Dispute" : "Report"}: {reasonLabel(r.target_kind, r.reason)}</p>
                      <Chip tone={s.tone}>{s.label}</Chip>
                    </div>
                    <p className="text-sm text-muted">{r.label ?? "Removed"}. Sent {shortDateTime(r.created_at)}.</p>
                    {r.note && <p className="text-sm">&ldquo;{r.note}&rdquo;</p>}
                    {r.resolution && <p className="text-sm"><span className="font-semibold">CricSplit:</span> {r.resolution}</p>}
                    {(r.status === "open" || r.status === "looking") && (
                      <ActionForm action={withdrawReport} className="pt-1" success="Taken back.">
                        <input type="hidden" name="id" value={r.id} />
                        <ConfirmSubmit label="Take it back" confirmLabel="Take it back" question="Sure?" />
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className={ui.hint}>
            A money problem (a dispute) never changes any amount by itself. If something needs fixing, the captain fixes it with an adjustment.
          </p>
        </div>
      </main>
    </>
  );
}
