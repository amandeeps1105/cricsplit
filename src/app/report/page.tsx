import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { raiseReport } from "@/lib/actions/reports";
import { REPORT_INTRO, REPORT_LIMITS, type ReportTarget } from "@shared/reports";
import { ReportFields } from "./ReportFields";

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

  return (
    <>
      <HeroHeader back="/profile/reports" eyebrow={row?.team_name ?? "CricSplit"} title="Report a problem" />
      <main className={ui.pageHero}>
        <div className={`${ui.card} relative z-10 -mt-20 space-y-4 p-4`}>
          {error || !row ? (
            <p className={ui.error} role="alert">You can&apos;t report this.</p>
          ) : (
            <ActionForm action={raiseReport} className="space-y-4">
              <input type="hidden" name="target" value={target} />
              <input type="hidden" name="id" value={id} />
              <div>
                <p className="font-semibold" data-testid="report-about">{row.label}</p>
                <p className={`${ui.hint} mt-1`}>{REPORT_INTRO[target]}</p>
              </div>
              <ReportFields target={target} hasProof={hasProof} />
              <SubmitButton pending="Sending…">Send to CricSplit</SubmitButton>
              <p className="text-xs text-muted">Up to {REPORT_LIMITS.perDay} reports a day. False reports can lead to a warning.</p>
            </ActionForm>
          )}
        </div>
      </main>
    </>
  );
}
