"use client";

import { useRef, useState } from "react";
import { Tip } from "@/components/Tip";
import { ActionForm } from "@/components/ActionForm";
import { SlideSubmit } from "@/components/forms";
import { ui } from "@/components/ui";
import { claimPayment } from "@/lib/actions/payments";
import { formatRupees, parseRupees } from "@/lib/money/split";
import { PayByQr } from "@/components/PayByQr";
import { ProofPicker, type PickedProof } from "@/components/ProofPicker";
import { PROOF_TEXT } from "@shared/proof";
import { UpiChangedWarning } from "./UpiChangedWarning";
import { cleanUtr, isValidUtr, matchesCovered, payNote, PAY_OPTIONS, type OpenMatch } from "@/lib/upi";

export function PayPanel({
  teamId,
  teamName,
  owedPaise,
  payee,
  payRef,
  openMatches = [],
}: {
  teamId: string;
  teamName: string;
  owedPaise: number;
  payee: { name: string; upiMasked: string | null; upiForLink: string | null; role: string; upiChangedAt?: string | null };
  /** This payment's reference, put in the UPI note so the collector can find it. */
  payRef?: string | null;
  /** Matches still owed for, oldest first: the note names the one(s) this amount clears. */
  openMatches?: OpenMatch[];
}) {
  const [amount, setAmount] = useState(owedPaise > 0 ? String(owedPaise / 100) : "");
  const [utr, setUtr] = useState("");
  const [how, setHow] = useState<string>("");
  // Section T: the screenshot is the main proof for UPI; the UTR is the fallback (either, or both).
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUtr, setShowUtr] = useState(false);
  const amountBox = useRef<HTMLInputElement>(null);
  const full = owedPaise > 0 ? String(owedPaise / 100) : "";
  const cash = how === "cash";
  const paise = parseRupees(amount) ?? 0;
  // UPI needs a screenshot or the 12-digit UTR; a UTR, when given, must be the 12 digits.
  const utrOk = utr === "" || isValidUtr(utr);
  const proven = proof !== null || (utr !== "" && isValidUtr(utr));
  const ready = paise > 0 && how !== "" && !uploading && (cash || (utrOk && proven));

  return (
    <div className="space-y-5">
      <section className={`${ui.card} p-5`}>
        <p className="label-mono text-muted"><span className="text-ink">1</span> · Pay {payee.name}</p>
        {owedPaise > 0 && (
          <div className="mt-3 flex gap-1 rounded-2xl bg-wash p-1" role="group" aria-label="How much">
            {[{ id: "full", label: `Full ${formatRupees(owedPaise)}`, on: amount === full },
              { id: "part", label: "Part of it", on: amount !== full }].map((o) => (
              <button key={o.id} type="button" aria-pressed={o.on}
                onClick={() => {
                  if (o.id === "full") setAmount(full);
                  else { setAmount(""); amountBox.current?.focus(); }
                }}
                className={`min-h-10 flex-1 rounded-xl text-sm font-semibold transition ${o.on ? "bg-card text-ink shadow-[0_2px_8px_-4px_rgb(11_15_20/0.45)]" : "text-muted"}`}>
                {o.label}
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 flex items-center gap-1 rounded-2xl border border-line bg-wash/60 px-4 py-2 transition focus-within:border-ink focus-within:ring-4 focus-within:ring-ink/10">
          <span className="amount-hero text-2xl text-muted">₹</span>
          <input
            ref={amountBox}
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ""))}
            inputMode="decimal"
            aria-label="Amount to pay"
            className="amount-hero w-full bg-transparent py-1 text-[2.5rem] outline-none"
          />
          <span className="label-mono shrink-0 text-faint">{paise === owedPaise ? "Full" : "Part"}</span>
        </div>
        {paise > 0 && paise < owedPaise && (
          <p className="mt-2 text-sm text-muted">You'll still owe {formatRupees(owedPaise - paise)} after this.</p>
        )}

        {payee.upiForLink ? (
          <>
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-wash px-3.5 py-2.5">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              <div className="min-w-0">
                <p className="text-xs text-muted">{payee.role}&apos;s UPI ID</p>
                <p className="truncate font-semibold">{payee.upiMasked}</p>
              </div>
              {payRef && (
                <div className="ml-auto shrink-0 text-right" data-testid="pay-ref">
                  <p className="text-xs text-muted">Reference</p>
                  <p className="label-mono font-semibold normal-case tracking-wider">{payRef}</p>
                </div>
              )}
            </div>
            {payee.upiChangedAt && <UpiChangedWarning name={payee.name} role={payee.role} at={payee.upiChangedAt} />}
            <PayByQr
              payTo={payee.name.split(" ")[0]}
              payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: paise, payRef,
                note: payNote({ payRef, team: teamName, matches: matchesCovered(openMatches, paise) }) }}
            />
            <p className={`${ui.hint} mt-2`}>The QR code fills in the amount{payRef ? <>, and <span className="whitespace-nowrap">{payRef}</span> in the payment note so {payee.name.split(" ")[0]} can find it</> : null}. Copying the UPI ID puts it straight into your clipboard without showing it.</p>
          </>
        ) : (
          <p className="mt-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            {payee.name} hasn't added a UPI ID yet. Pay them in cash or ask for their UPI ID; they record cash payments themselves.
          </p>
        )}
      </section>

      <section className={`${ui.card} p-5`}>
        <p className="label-mono text-muted"><span className="text-ink">2</span> · Tell {payee.name.split(" ")[0]} you&apos;ve paid</p>
        <ActionForm action={claimPayment} className="mt-3 space-y-4">
          <input type="hidden" name="team" value={teamId} />
          <input type="hidden" name="amount" value={amount} />
          <input type="hidden" name="how" value={how} />
          <input type="hidden" name="proof" value={!cash && proof ? proof.path : ""} />
          <div>
            <p className={ui.label}>How did you pay?</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How did you pay?">
              {PAY_OPTIONS.map((o) => {
                const on = how === o.value;
                return (
                  <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setHow(o.value)}
                    className={`min-h-10 rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-95 ${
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
              <div>
                <ProofPicker teamId={teamId} value={proof} onUploading={setUploading}
                  onChange={(p, removed) => { setProof(p); if (removed) setShowUtr(true); }} />
                {!proof && <p className={`${ui.hint} mt-1.5`}>{PROOF_TEXT.hint}</p>}
              </div>
              {showUtr || utr !== "" ? (
                <div>
                  <div className="flex items-center"><label htmlFor="utr" className={`${ui.label} mb-0`}>UPI reference (UTR){proof ? ", optional" : ""}</label><Tip id="utr" label="the UTR" /></div>
                  <div className="mb-1.5" />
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
                <button type="button" onClick={() => setShowUtr(true)} className="text-sm font-semibold text-muted underline underline-offset-2">
                  {PROOF_TEXT.utrInstead}
                </button>
              )}
              {!proven && !uploading && <p className={ui.hint} data-testid="proof-needed">{PROOF_TEXT.needOne}</p>}
            </div>
          )}
          {cash && <p className={ui.hint}>{payee.name.split(" ")[0]} will approve it once they have the cash.</p>}
          <SlideSubmit pending="Sending…" disabled={!ready}>
            Submit {paise > 0 ? formatRupees(paise) : ""} for review
          </SlideSubmit>
          <p className={`${ui.hint} text-center`}>
            Your payment time is locked the moment you submit. It shows In Review until {payee.name.split(" ")[0]} approves it, and
            your Form uses the time you paid.
          </p>
        </ActionForm>
      </section>
    </div>
  );
}
