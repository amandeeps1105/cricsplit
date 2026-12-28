import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { adminSetReport } from "@/lib/actions/reports";
import { AdminProof } from "./AdminProof";
import { shortDateTime } from "@/lib/format";
import { REPORT_LIMITS, REPORT_STATUS, reasonLabel, type ReportStatus, type ReportTarget } from "@shared/reports";
import { FilterPills } from "../kit";
import { InboxFrame } from "../InboxFrame";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reports | Admin" };

interface AdminReport {
  id: string; kind: "report" | "dispute"; target_kind: ReportTarget; reason: string; note: string | null; status: ReportStatus;
  resolution: string | null; created_at: string; closed_at: string | null; team_id: string; team_name: string; match_id: string | null;
  reporter_id: string; reporter_name: string; about_id: string | null; about_name: string | null; label: string | null;
  proof_shared: boolean; proof_views: number;
}

const FILTERS = [
  { value: "open", label: "To Look At" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

/**
 * Reports and money disputes from players (security round 3b). You decide: Looking into it,
 * Resolved or Dismissed, with a note the player sees. A dispute never changes amounts; fix
 * them with an adjustment, and use Players → Warn, hold or ban for the person if needed.
 */
export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter: f } = await searchParams;
  const filter = FILTERS.some((x) => x.value === f) ? f! : "open";
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_reports", { p_filter: filter });
  const reports = (data ?? []) as AdminReport[];

  mustAnswer();
  return (
    <InboxFrame tab="reports">
      <h2 className="sr-only">Reports</h2>
      <FilterPills label="Reports" options={FILTERS} active={filter} hrefFor={(v) => (v === "open" ? "/admin/reports" : `/admin/reports?filter=${v}`)} />
      {reports.length === 0 ? (
        <div className="mt-4"><EmptyState title={filter === "open" ? "Nothing to look at" : "None"}>Reports and disputes from players show up here.</EmptyState></div>
      ) : (
        <ul className="mt-4 space-y-3.5" aria-label="Reports"><Steady>
          {reports.map((r) => {
            const open = r.status === "open" || r.status === "looking";
            return (
              <li key={r.id} className={`${ui.card} space-y-2.5 p-[1.125rem]`} data-admin-report={r.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={r.kind === "dispute" ? "red" : "neutral"}>{r.kind === "dispute" ? "Money dispute" : "Report"}</Chip>
                  <Chip tone={REPORT_STATUS[r.status].tone}>{REPORT_STATUS[r.status].label}</Chip>
                  <span className="text-[13px] text-muted">{shortDateTime(r.created_at)}</span>
                </div>
                <p className="text-lg font-[550]">{reasonLabel(r.target_kind, r.reason)}</p>
                <p className="text-sm text-muted">
                  {r.target_kind === "player" ? "About " : r.target_kind === "payment" ? "Payment " : "Match "}
                  {r.label ?? "removed"}, {r.team_name}. From {r.reporter_name}
                  {r.about_name && r.target_kind === "payment" ? ` (payment by ${r.about_name})` : ""}.
                </p>
                {r.note && <p className="text-sm">&ldquo;{r.note}&rdquo;</p>}
                <p className="flex flex-wrap gap-x-4 text-[15px]">
                  {r.match_id && <Link href={`/matches/${r.match_id}`} className={`${ui.link} inline-flex min-h-11 items-center`}>Open match</Link>}
                  {r.target_kind === "payment" && <Link href={`/teams/${r.team_id}/payments`} className={`${ui.link} inline-flex min-h-11 items-center`}>Team payments</Link>}
                  {r.about_id && <Link href={`/admin/players?q=${r.about_id}&standing=${r.about_id}`} className={`${ui.link} inline-flex min-h-11 items-center`}>Warn, hold or ban</Link>}
                </p>
                {r.proof_shared && open && (
                  <div className="rounded-2xl bg-wash px-3.5 py-2.5 text-sm">
                    <AdminProof reportId={r.id} />
                    <p className="mt-1 text-[13px] text-muted">
                      Shared for this dispute. The player and captain are told each time you open it
                      {r.proof_views > 0 ? ` (opened ${r.proof_views} time${r.proof_views === 1 ? "" : "s"})` : ""}.
                    </p>
                  </div>
                )}
                {r.resolution && <p className="text-sm"><span className="font-semibold">Your note:</span> {r.resolution}</p>}
                {open && (
                  <ActionForm action={adminSetReport} className="space-y-2.5 border-t border-line pt-3.5" success="Saved." floating>
                    <input type="hidden" name="id" value={r.id} />
                    <label htmlFor={`status-${r.id}`} className={ui.label}>What</label>
                    <select id={`status-${r.id}`} name="status" className={ui.select} defaultValue="resolved">
                      {r.status === "open" && <option value="looking">Looking into it (no note needed)</option>}
                      <option value="resolved">Resolved</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                    <label htmlFor={`note-${r.id}`} className={ui.label}>Note (the player sees it)</label>
                    <textarea id={`note-${r.id}`} name="note" rows={2} maxLength={REPORT_LIMITS.note} className={ui.input} />
                    <SubmitButton className={ui.button} pending="Saving…">Save</SubmitButton>
                  </ActionForm>
                )}
              </li>
            );
          })}
        </Steady></ul>
      )}
    </InboxFrame>
  );
}
