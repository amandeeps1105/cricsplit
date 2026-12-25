"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmPayment } from "@/lib/actions/payments";
import type { ActionResult } from "@/lib/actions/result";
import { OFFLINE } from "@/components/ActionForm";
import { FormError, Pending } from "@/components/forms";
import { PaidSignalIcon } from "@/components/icons";
import { toast } from "@/components/Toaster";
import { ui } from "@/components/ui";
import { RejectControl } from "./RejectControl";

/** How long "Approved" stays before the list moves on. */
const SHOW_DONE = 1600;

async function approve(prev: ActionResult, form: FormData): Promise<ActionResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { error: OFFLINE };
  try {
    return await confirmPayment(prev, form);
  } catch (e) {
    if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) return { error: OFFLINE };
    throw e;
  }
}

/**
 * Under a payment to check: Approve, Not received, and "Paid in cash instead?". Approve answers at once (owner, 25 Dec 2026):
 * "Approving…" while the others rest, then a green "Approved" for a moment, and then the payment leaves the list.
 */
export function ReviewActions({ teamId, paymentId, method, said, first, tellsPlayer }: {
  teamId: string; paymentId: string;
  /** How the player says he paid; "Paid … instead?" offers the other one. */
  method: "upi" | "cash" | null;
  /** The same, as written on the ticket ("Google Pay"). */
  said: string;
  /** The player's first name. */
  first: string;
  /** Not for the approver's own payment. */
  tellsPlayer: boolean;
}) {
  const [state, action, pending] = useActionState(approve, {});
  const [as, setAs] = useState<"same" | "other">("same");
  const router = useRouter();
  const [, startTransition] = useTransition();
  useEffect(() => {
    if (state.gone) toast(state.gone);
    if (!state.ok && !state.gone) return;
    const t = setTimeout(() => startTransition(() => router.refresh()), state.ok ? SHOW_DONE : 30);
    return () => clearTimeout(t);
  }, [state, router]);

  if (state.ok) {
    return (
      <p role="status" data-testid="approved" className="mt-3 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-turf px-5 text-[17px] font-[650] text-pitch">
        <PaidSignalIcon size={24} /> {tellsPlayer ? `Approved, ${first} is told` : "Approved"}
      </p>
    );
  }
  const other = method === "upi" ? "cash" : "upi";
  const instead = method === "upi" ? "in cash" : "by UPI";
  const rest = pending ? "pointer-events-none opacity-40" : "";
  return (
    <div aria-busy={pending}>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <form action={action} onSubmit={() => setAs("same")} className="contents">
          <input type="hidden" name="payment" value={paymentId} />
          <button type="submit" disabled={pending} className={`${ui.button} !w-auto min-w-0 flex-1 ${pending && as === "other" ? "!opacity-40" : ""}`}>
            {pending && as === "same" ? <Pending>Approving…</Pending> : <><PaidSignalIcon size={22} /> Approve</>}
          </button>
        </form>
        <div className={`contents ${pending ? "[&>*]:pointer-events-none [&>*]:opacity-40" : ""}`} inert={pending}>
          <RejectControl teamId={teamId} paymentId={paymentId} label="Not received" />
        </div>
      </div>
      {/* Owner, 15 Dec 2026: he picked UPI but handed over cash (or the other way round).
          Approve it as what really happened; amount and payment time stay the same. */}
      {method && (
        <details className={`mt-1 ${as === "same" ? rest : ""}`} data-testid="approve-other-way">
          <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center px-3 text-[15px] font-semibold text-muted underline decoration-ink/25 underline-offset-4 [&::-webkit-details-marker]:hidden">
            Paid {instead} instead?
          </summary>
          <p className="mt-1 text-center text-[15px] text-muted text-balance">
            {first} said {said}. If you got the money {instead}, approve it that way so the history is right. The amount and
            payment time stay the same.
          </p>
          <form action={action} onSubmit={() => setAs("other")} className="mt-3 block">
            <input type="hidden" name="payment" value={paymentId} />
            <input type="hidden" name="method" value={other} />
            <button type="submit" disabled={pending} className={ui.buttonGhost}>
              {pending && as === "other" ? <Pending>Approving…</Pending> : <>Approve as {other === "cash" ? "cash" : "UPI"}</>}
            </button>
          </form>
        </details>
      )}
      <FormError message={state.error} />
    </div>
  );
}
