import Link from "next/link";
import { Chip } from "@/components/kit";
import { NotReceivedSignalIcon, PaidSignalIcon, ReceiptIcon, ReviewSignalIcon } from "@/components/icons";
import { MyProof } from "@/components/MyProof";
import { TakeBack } from "@/components/TakeBack";
import type { Payment } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { paymentStatus } from "@shared/payments";
import { proofStatus } from "@shared/proof";
import { Steady } from "./Steady";

/**
 * One of a player's own payments (Pay and Payments): the umpire's signal, what it was, the amount and its status, and what
 * he can still do with it (see or change the screenshot, take it back, report a problem).
 */
export function PaymentRow({ p, teamId, title, under, paidFor, proofUrl, children }: {
  p: Payment; teamId: string; title: React.ReactNode;
  /** Right under the title: whose team it is, when two have the same name. */
  under?: React.ReactNode;
  paidFor?: string | null; proofUrl: string | null;
  /** The small line: how and when. */
  children: React.ReactNode;
}) {
  const status = paymentStatus(p);
  const inReview = p.status === "claimed" && !!p.claimed_by_player;
  return (
    <li className="flex items-start gap-3 px-[1.125rem] py-4">
      <span className={`mt-0.5 shrink-0 ${p.status === "confirmed" ? "text-pitch" : p.not_received ? "text-owe" : "text-muted"}`}>
        {p.status === "claimed" ? <ReviewSignalIcon size={24} /> : p.status === "confirmed" ? <PaidSignalIcon size={24} />
          : p.not_received ? <NotReceivedSignalIcon size={24} /> : <ReceiptIcon size={24} />}
      </span>
      <div className="min-w-0 flex-1"><Steady>
        <p className="break-words font-semibold">{title}</p>
        {under}
        <p className="mt-0.5 break-words text-[13px] text-muted">{children}</p>
        {paidFor && <p className="mt-0.5 break-words text-[13px] text-muted" data-testid="paid-for">{paidFor}</p>}
        {p.method === "upi" && (p.claimed_by_player ? p.direction === "in" : proofStatus(p) !== "none") && (
          <MyProof paymentId={p.id} teamId={teamId} url={proofUrl} inReview={inReview}
            hasProof={!!p.proof_added_at} changes={p.proof_changes ?? 0} deleted={proofStatus(p) === "deleted"} />
        )}
        {inReview && p.direction === "in" && <TakeBack paymentId={p.id} teamId={teamId} amountPaise={p.amount_paise} />}
        {p.direction === "in" && p.method !== "write_off" && (
          <Link href={`/report?payment=${p.id}`} prefetch={false} className="mt-1 inline-block text-[13px] font-semibold text-muted underline underline-offset-2">Report a problem</Link>
        )}
      </Steady></div>
      <div className="shrink-0 text-right">
        <p className="numerals text-[17px] font-semibold">{formatRupees(p.amount_paise)}</p>
        <Chip tone={status.tone}>{status.label}</Chip>
      </div>
    </li>
  );
}
