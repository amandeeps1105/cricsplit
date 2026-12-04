"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProofPicker } from "@/components/ProofPicker";
import { ProofView } from "@/components/ProofView";
import { replacePaymentProof } from "@/lib/actions/payments";
import { PROOF_MAX_CHANGES, PROOF_TEXT } from "@shared/proof";

/**
 * Under a player's own UPI payment (section T): View screenshot, and while it's In Review,
 * Change screenshot (or Add one if he gave only the UTR). At most 3 changes.
 */
export function MyProof({
  paymentId, teamId, url, inReview, hasProof, changes, deleted,
}: {
  paymentId: string;
  teamId: string;
  url: string | null;
  inReview: boolean;
  hasProof: boolean;
  changes: number;
  deleted: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const canChange = inReview && (!hasProof || changes < PROOF_MAX_CHANGES);

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="my-proof">
      {url && <ProofView url={url} variant="link" />}
      {deleted && <span className="text-xs text-faint">{PROOF_TEXT.deleted}</span>}
      {canChange && (
        <ProofPicker teamId={teamId} value={null} compact label={saving ? "Saving…" : hasProof ? "Change screenshot" : "Add screenshot"}
          onChange={(p) => {
            if (!p) return;
            const form = new FormData();
            form.set("payment", paymentId);
            form.set("proof", p.path);
            start(async () => {
              const r = await replacePaymentProof({}, form);
              if (r.error) setError(r.error);
              else { setError(null); router.refresh(); }
            });
          }} />
      )}
      {error && <p className="w-full text-xs text-owe" role="alert">{error}</p>}
    </div>
  );
}
