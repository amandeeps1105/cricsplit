import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { raiseReport } from "@/lib/actions/reports";
import { REPORT_INTRO, REPORT_LIMITS, type ReportTarget } from "@shared/reports";
import { ReportFields } from "./ReportFields";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Report a problem" };

type Params = { payment?: string; match?: string; player?: string };

/**
 * "Report a problem" with a payment, a match or a teammate (security round 3b). One form: a reason
 * and a note. Money reasons go to CricSplit as a dispute (the captain and treasurer can see it);
 * the rest are reports only CricSplit sees.
 */
export default async function ReportPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const target: ReportTarget | null = params.payment ? "payment" : params.match ? "match" : params.player ? "player" : null;
  const id = params.payment ?? params.match ?? params.player ?? "";
  if (!target || !/^[0-9a-f-]{36}$/.test(id)) redirect("/dashboard");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_target", { p_target_kind: target, p_target: id });
  const row = ((data ?? []) as { label: string; team_name: string }[])[0];
  // Section T: a payment with a screenshot offers "Let the CricSplit admin see the payment screenshot".
  const hasProof = target === "payment" && row ? (await supabase.rpc("payment_has_proof", { p_payment: id })).data === true : false;

  mustAnswer();
  return (
    <PlainPage back="/profile/reports" line={row?.team_name ?? "CricSplit"} title="Report a Problem">
      {error || !row ? (
        <p className={ui.error} role="alert">You can&apos;t report this.</p>
      ) : (
        <ActionForm action={raiseReport} className="space-y-5">
          <input type="hidden" name="target" value={target} />
          <input type="hidden" name="id" value={id} />
          <div className={`${ui.card} p-[1.125rem]`}>
            <p className="break-words font-semibold" data-testid="report-about">{row.label}</p>
            <p className="mt-1 text-[15px] leading-relaxed text-muted">{REPORT_INTRO[target]}</p>
          </div>
          <ReportFields target={target} hasProof={hasProof} />
          <SubmitButton pending="Sending…">Send to CricSplit</SubmitButton>
          <PageNote>Up to {REPORT_LIMITS.perDay} reports a day. False reports can lead to a warning.</PageNote>
        </ActionForm>
      )}
    </PlainPage>
  );
}
