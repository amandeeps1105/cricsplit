import { Steady } from "@/components/Steady";
import { shortDay } from "@/lib/format";
import { reasonLabel, reportAbout, reportOutcome, type ReportStatus, type ReportTarget } from "@shared/reports";

function Step({ who, did, waiting = false, last = false, children }: { who: string; did: string; waiting?: boolean; last?: boolean; children: React.ReactNode }) {
  return (
    <li className={`relative text-pretty break-words pl-8 text-[15px] leading-snug ${last ? "" : "pb-4"}`}>
      <span aria-hidden className={`absolute left-[3px] top-[3px] size-3.5 rounded-full ${waiting ? "border-[2.5px] border-bail" : "bg-ink"}`} />
      {!last && <span aria-hidden className="absolute bottom-0 left-[9px] top-[23px] w-0.5 bg-line" />}
      <p className="text-muted"><span className="font-semibold text-ink">{who}</span> {did}</p>
      {children}
    </li>
  );
}

/** A report step by step: what was reported, then CricSplit's answer (owner, 27 Dec 2026). Payments shows the player's name, his own page "You". */
export function ReportSteps({ who, dispute, report: r }: {
  who: string; dispute: boolean;
  report: { target_kind: ReportTarget; reason: string; note: string | null; status: ReportStatus; resolution: string | null; created_at: string; closed_at: string | null; label: string | null };
}) {
  const out = reportOutcome(r, dispute);
  return (
    <ol><Steady>
      <Step who={who} did={`reported, ${shortDay(r.created_at)}`}>
        <p className="mt-0.5 text-[17px] font-semibold">&ldquo;{reasonLabel(r.target_kind, r.reason)}&rdquo;</p>
        {r.note && <p className="mt-0.5">&ldquo;{r.note}&rdquo;</p>}
        <p className="mt-0.5">{reportAbout(r.target_kind, r.label)}</p>
      </Step>
      <Step who="CricSplit" did={`${out.did}${!out.waiting && r.closed_at ? `, ${shortDay(r.closed_at)}` : ""}`} waiting={out.waiting} last>
        <p className="mt-0.5 text-[17px] font-semibold">{out.says}</p>
        {out.hint && <p className="mt-0.5">{out.hint}</p>}
      </Step>
    </Steady></ol>
  );
}
