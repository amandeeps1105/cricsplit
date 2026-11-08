"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { claimPayment } from "@/lib/actions/payments";
import { formatRupees, parseRupees } from "@/lib/money/split";
import { cleanUtr, upiLink } from "@/lib/upi";

export function PayPanel({
  teamId,
  teamName,
  owedPaise,
  payee,
}: {
  teamId: string;
  teamName: string;
  owedPaise: number;
  payee: { name: string; upiId: string | null; role: string };
}) {
  const [amount, setAmount] = useState(owedPaise > 0 ? String(owedPaise / 100) : "");
  const [copied, setCopied] = useState(false);
  const [utr, setUtr] = useState("");
  const paise = parseRupees(amount) ?? 0;

  async function copy() {
    if (!payee.upiId) return;
    try {
      await navigator.clipboard.writeText(payee.upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the ID is visible to copy by hand */
    }
  }

  return (
    <div className="space-y-5">
      <section className={`${ui.card} p-5`}>
        <p className="text-sm font-semibold capitalize text-muted">1. Pay {payee.name}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-2xl font-extrabold">₹</span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ""))}
            inputMode="decimal"
            aria-label="Amount to pay"
            className="numerals w-full rounded-xl border border-line px-3 py-2 text-3xl font-extrabold outline-none focus:border-outfield"
          />
        </div>
        {paise > 0 && paise < owedPaise && (
          <p className="mt-2 text-sm text-muted">You'll still owe {formatRupees(owedPaise - paise)} after this.</p>
        )}

        {payee.upiId ? (
          <>
            <a
              href={paise > 0 ? upiLink({ upiId: payee.upiId, payeeName: payee.name, amountPaise: paise, note: `CricSplit ${teamName}` }) : undefined}
              aria-disabled={paise <= 0}
              className={`${ui.button} mt-4 ${paise <= 0 ? "pointer-events-none opacity-60" : ""}`}
            >
              Pay {paise > 0 ? formatRupees(paise) : ""} with a UPI app
            </a>
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-turf px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs text-muted">{payee.role}'s UPI ID</p>
                <p className="truncate font-semibold">{payee.upiId}</p>
              </div>
              <button type="button" onClick={copy} className={ui.buttonSmall}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className={`${ui.hint} mt-2`}>The button opens GPay, PhonePe or Paytm on your phone. On a computer, copy the UPI ID instead.</p>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-[#fdf6e0] px-4 py-3 text-sm text-[#5c3f0a]">
            {payee.name} hasn't added a UPI ID yet. Pay them in cash or ask for their UPI ID; they record cash payments themselves.
          </p>
        )}
      </section>

      <section className={`${ui.card} p-5`}>
        <p className="text-sm font-semibold capitalize text-muted">2. Tell {payee.name.split(" ")[0]} you've paid</p>
        <ActionForm action={claimPayment} className="mt-3 space-y-3">
          <input type="hidden" name="team" value={teamId} />
          <input type="hidden" name="amount" value={amount} />
          <div>
            <label htmlFor="utr" className={ui.label}>
              UPI reference (UTR) <span className="font-normal text-muted">(recommended)</span>
            </label>
            <input id="utr" name="utr" value={utr} onChange={(e) => setUtr(cleanUtr(e.target.value))} inputMode="numeric"
              placeholder="12-digit number from your UPI app" className={ui.input} maxLength={35} />
            <p className={`${ui.hint} mt-1.5`}>Find it under the payment's details in your UPI app. It helps {payee.name.split(" ")[0]} match your payment quickly.</p>
          </div>
          <SubmitButton pending="Sending…" disabled={paise <= 0}>
            I've paid {paise > 0 ? formatRupees(paise) : ""}
          </SubmitButton>
          <p className={`${ui.hint} text-center`}>Your payment counts from now. It's marked confirmed once they check it.</p>
        </ActionForm>
      </section>
    </div>
  );
}
