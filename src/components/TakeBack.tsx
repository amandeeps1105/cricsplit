import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { formatRupees } from "@/lib/money/split";
import { takeBackPayment } from "@/lib/actions/payments";

/**
 * "Take it back" (owner, 16 Dec 2026): under the player's own payment while it's In Review.
 * It leaves In Review with no late mark; he can send it again (which locks a new time).
 */
export function TakeBack({ paymentId, teamId, amountPaise }: { paymentId: string; teamId: string; amountPaise: number }) {
  return (
    <ActionForm action={takeBackPayment} className="mt-1" floating success="Taken back. You can send it again.">
      <input type="hidden" name="payment" value={paymentId} />
      <input type="hidden" name="team" value={teamId} />
      <ConfirmSubmit label="Take it back" confirmLabel="Take it back"
        question={`Take back this ${formatRupees(amountPaise)} payment? It leaves In Review and your captain is told. If you've paid, send it again with the right details.`}
        className="text-xs font-semibold text-owe underline underline-offset-2" />
    </ActionForm>
  );
}
