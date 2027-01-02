"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Tip } from "@/components/Tip";
import { ActionForm } from "@/components/ActionForm";
import { SlideSubmit } from "@/components/forms";
import { GlassTabs } from "@/components/GlassTabs";
import { ui } from "@/components/ui";
import { claimPayment } from "@/lib/actions/payments";
import { formatRupees, parseRupees } from "@/lib/money/split";
import { PayByQr } from "@/components/PayByQr";
import { ProofPicker, type PickedProof } from "@/components/ProofPicker";
import { PROOF_TEXT } from "@shared/proof";
import { usePaySteps } from "./PaySteps";
import { UpiChangedWarning } from "./UpiChangedWarning";
import { cleanUtr, isValidUtr, matchesCovered, payNote, PAY_OPTIONS, type OpenMatch } from "@/lib/upi";

const HEADING = "font-display text-xl font-[550] capitalize tracking-[-0.02em] outline-none";

export function PayPanel({
  teamId,
  teamName,
  owedPaise,
  payee,
  payRef,
  payer,
  openMatches = [],
}: {
  teamId: string;
  teamName: string;
  owedPaise: number;
  payee: { name: string; upiMasked: string | null; upiForLink: string | null; role: string; upiChangedAt?: string | null };
  /** This payment's reference, put in the UPI note so the collector can find it. */
  payRef?: string | null;
  /** His own name, for the payment note. */
  payer?: string | null;
  /** Matches still owed for, oldest first: the note names the one(s) this amount clears. */
  openMatches?: OpenMatch[];
}) {
  const { step, amount, setAmount, tell } = usePaySteps();
  const [part, setPart] = useState(false);
  const [utr, setUtr] = useState("");
  const [how, setHow] = useState<string>("");
  // Section T: the screenshot is the main proof for UPI; the UTR is the fallback (either, or both).
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUtr, setShowUtr] = useState(false);
  const amountBox = useRef<HTMLInputElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const full = owedPaise > 0 ? String(owedPaise / 100) : "";
  const first = payee.name.split(" ")[0];
  const cash = how === "cash";
  const paise = parseRupees(amount) ?? 0;
  // UPI needs a screenshot or the 12-digit UTR; a UTR, when given, must be the 12 digits.
  const utrOk = utr === "" || isValidUtr(utr);
  const proven = proof !== null || (utr !== "" && isValidUtr(utr));
  const ready = paise > 0 && how !== "" && !uploading && (cash || (utrOk && proven));

  // Step 2 opens on its question, for screen readers and the keyboard.
  useEffect(() => { if (step === 2) question.current?.focus({ preventScroll: true }); }, [step]);

  const paid = (
    <button type="button" onClick={tell} disabled={paise <= 0} className={`${ui.button} min-w-0 flex-1`}>I&apos;ve Paid</button>
  );

  return (
    <>
      <section hidden={step !== 1} aria-label={`Pay ${payee.name}`}>
        {owedPaise > 0 && (
          <GlassTabs kind="buttons" label="How much" className="mb-[0.9375rem]" value={part ? "part" : "full"}
            options={[{ id: "full", label: "Full Amount" }, { id: "part", label: <span className="normal-case">Part of It</span> }]}
            onPick={(id) => {
              if (id === "full") { setPart(false); setAmount(full); return; }
              if (part) return;
              // The box has to be on the page before it can take the tap's focus (iPhone opens the keyboard only then).
              flushSync(() => { setPart(true); setAmount(""); });
              amountBox.current?.focus();
            }} />
        )}
        <div hidden={!part && owedPaise > 0} className="mb-4">
          <div className="flex items-center gap-1 rounded-[1.25rem] border border-line bg-field px-4 py-1.5 transition focus-within:border-ink focus-within:ring-4 focus-within:ring-ink/10">
            <span className="amount-hero text-2xl text-muted">₹</span>
            <input
              ref={amountBox}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ""))}
              inputMode="decimal"
              aria-label="Amount to pay"
              className="amount-hero w-full min-w-0 bg-transparent py-1 text-[2.25rem] outline-none"
            />
          </div>
          {paise > 0 && paise < owedPaise && (
            <p className="px-1.5 pt-2 text-sm text-muted">You&apos;ll still owe {formatRupees(owedPaise - paise)} after this.</p>
          )}
        </div>

        {payee.upiForLink ? (
          <>
            {payee.upiChangedAt && <div className="mb-4"><UpiChangedWarning name={payee.name} role={payee.role} at={payee.upiChangedAt} /></div>}
            <PayByQr
              payTo={first}
              payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: paise, payRef,
                note: payNote({ payRef, payer, team: teamName, matches: matchesCovered(openMatches, paise) }) }}
              ticket={{ upiMasked: payee.upiMasked, role: payee.role, next: paid }}
            />
          </>
        ) : (
          <>
            <p className="mb-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
              {payee.name} hasn&apos;t added a UPI ID yet. Pay them in cash or ask for their UPI ID; they record cash payments themselves.
            </p>
            <div className="flex">{paid}</div>
          </>
        )}
        <p className={`${ui.hint} mt-3 text-center`}>{first} only knows once you tap I&apos;ve Paid and submit.</p>
      </section>

      <section hidden={step !== 2} aria-label={`Tell ${first} you've paid`}>
        <ActionForm action={claimPayment} className="space-y-5">
          <input type="hidden" name="team" value={teamId} />
          <input type="hidden" name="amount" value={amount} />
          <input type="hidden" name="how" value={how} />
          <input type="hidden" name="proof" value={!cash && proof ? proof.path : ""} />
          <div>
            <h2 ref={question} tabIndex={-1} className={`${HEADING} mb-3`}>How did you pay?</h2>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="How did you pay?">
              {PAY_OPTIONS.map((o) => {
                const on = how === o.value;
                return (
                  <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setHow(o.value)}
                    className={`min-h-[2.875rem] rounded-full border px-1 text-[15px] font-semibold capitalize leading-tight transition active:scale-95 max-[374px]:text-[13.5px] ${
                      on ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink"
                    }`}>
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
          {how !== "" && !cash && (
            <div className="space-y-3">
              <h2 className={HEADING}>Show that you paid</h2>
              <div>
                <ProofPicker teamId={teamId} value={proof} onUploading={setUploading}
                  onChange={(p, removed) => { setProof(p); if (removed) setShowUtr(true); }} />
                {!proof && <p className={`${ui.hint} mt-2 px-1.5`}>{PROOF_TEXT.hint}</p>}
              </div>
              {showUtr || utr !== "" ? (
                <div>
                  <div className="mb-1.5 flex items-center"><label htmlFor="utr" className={`${ui.label} mb-0`}>UPI reference (UTR){proof ? ", optional" : ""}</label><Tip id="utr" label="the UTR" /></div>
                  <input id="utr" name="utr" value={utr} onChange={(e) => setUtr(cleanUtr(e.target.value))} inputMode="numeric"
                    autoComplete="off" placeholder="12-digit number" className={`${ui.input} numerals tracking-wider`}
                    aria-describedby="utr-hint" />
                  <p id="utr-hint" className={`${ui.hint} mt-1.5`}>
                    {utr.length > 0 && utr.length < 12
                      ? `${utr.length} of 12 digits`
                      : "It's in the payment's details in your UPI app."}
                  </p>
                </div>
              ) : (
                <button type="button" onClick={() => setShowUtr(true)} className="min-h-11 px-1.5 text-left normal-case text-[15px] font-semibold text-muted underline underline-offset-[3px]">
                  {PROOF_TEXT.utrInstead}
                </button>
              )}
              {!proven && !uploading && <p className={`${ui.hint} px-1.5`} data-testid="proof-needed">{PROOF_TEXT.needOne}</p>}
            </div>
          )}
          {cash && <p className={`${ui.hint} px-1.5`}>{first} will approve it once they have the cash.</p>}
          <SlideSubmit pending="Sending…" saved="Payment Sent" disabled={!ready}>
            {ready ? `Submit ${formatRupees(paise)} for review` : how === "" ? "Choose How You Paid" : uploading ? "Uploading…" : "Add Your Proof First"}
          </SlideSubmit>
          <p className={`${ui.hint} px-2 text-center`}>
            Your payment time is locked the moment you submit. It shows In Review until {first} approves it, and
            your Form uses the time you paid.
          </p>
        </ActionForm>
      </section>
    </>
  );
}
