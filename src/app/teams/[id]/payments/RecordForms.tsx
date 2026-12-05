"use client";

import { useState } from "react";
import { ActionForm, type ConfirmSpec } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ProofPicker, type PickedProof } from "@/components/ProofPicker";
import { ui } from "@/components/ui";
import { discardPaymentProof, recordPayment } from "@/lib/actions/payments";
import { formatRupees, parseRupees } from "@shared/money/split";
import { HINTS, LIMITS } from "@shared/text-rules";

export interface RecordPlayer {
  id: string;
  /** What the dropdown says ("Rahul Sharma, owes ₹300"). */
  label: string;
  name: string;
}

/**
 * "Check before you record" (owner, 5 Dec 2026): the payment written out before it saves,
 * because a recorded payment is approved at once. Warns when the player already has the same
 * amount In Review (likely the same money).
 */
export function recordCheck(form: FormData, opts: {
  name: (id: string) => string;
  direction: "in" | "out";
  inReview?: Record<string, number[]>;
}): ConfirmSpec | null {
  const player = String(form.get("player") ?? "");
  const amount = parseRupees(String(form.get("amount") ?? ""));
  if (!player || !amount || amount <= 0) return null; // let the form say what's missing
  const upi = form.get("method") === "upi";
  const who = opts.name(player);
  const first = who.split(" ")[0];
  const proof = upi ? (form.get("proof") ? ", screenshot added" : ", no screenshot") : "";
  const same = opts.direction === "in" && (opts.inReview?.[player] ?? []).includes(amount);
  return opts.direction === "in"
    ? {
        title: "Check before you record",
        body: (
          <>
            <p><b className="numerals">{formatRupees(amount)}</b> from <b>{who}</b>, paid by <b>{upi ? "UPI" : "cash"}</b>{proof}.</p>
            <p className="text-muted">This is approved straight away and comes off what {first} owes. Are the player, amount and method right?</p>
          </>
        ),
        warning: same
          ? `${first} already submitted ${formatRupees(amount)} that's waiting for approval. If it's the same money, go back and approve that one instead.`
          : null,
        yes: "Yes, record it",
      }
    : {
        title: "Check before you record",
        body: (
          <>
            <p><b className="numerals">{formatRupees(amount)}</b> paid back to <b>{who}</b> by <b>{upi ? "UPI" : "cash"}</b>{proof}.</p>
            <p className="text-muted">It&apos;s saved straight away. Are the player, amount and method right?</p>
          </>
        ),
        yes: "Yes, record it",
      };
}

/** Cash | UPI, and for UPI the optional screenshot (for this player) and details line. */
function HowPaid({ teamId, player, how, setHow, proof, setProof, setBusy, details = true }: {
  teamId: string; player: string; how: "cash" | "upi"; setHow: (h: "cash" | "upi") => void;
  proof: PickedProof | null; setProof: (p: PickedProof | null) => void; setBusy: (b: boolean) => void; details?: boolean;
}) {
  return (
    <>
      <input type="hidden" name="method" value={how} />
      <input type="hidden" name="proof" value={how === "upi" && proof ? proof.path : ""} />
      <div className="flex gap-1 rounded-2xl bg-wash p-1" role="radiogroup" aria-label="How was it paid?">
        {([{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }] as const).map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={how === o.id} onClick={() => setHow(o.id)}
            className={`min-h-10 flex-1 rounded-xl text-sm font-semibold transition ${how === o.id ? "bg-card text-ink shadow-[0_2px_8px_-4px_rgb(11_15_20/0.45)]" : "text-muted"}`}>
            {o.label}
          </button>
        ))}
      </div>
      {how === "upi" && (
        <>
          {player ? (
            <div>
              <ProofPicker teamId={teamId} forPlayer={player} value={proof} onChange={(p) => setProof(p)} onUploading={setBusy}
                label="Add payment screenshot (optional)" />
              {!proof && <p className={`${ui.hint} mt-1.5`}>The screenshot the player sent you, if you have one.</p>}
            </div>
          ) : (
            <p className={ui.hint}>Pick the player first to add their payment screenshot (optional).</p>
          )}
          {details && (
            <label className="block">
              <span className={ui.label}>UPI details (optional)</span>
              <input name="note" maxLength={LIMITS.reason} autoComplete="off" placeholder="UTR or app, e.g. Google Pay 412345678901"
                className={ui.input} aria-describedby="upi-details-hint" />
              <span id="upi-details-hint" className={`${ui.hint} mt-1 block normal-case`}>{HINTS.text} Shown in History.</span>
            </label>
          )}
        </>
      )}
    </>
  );
}

/** A screenshot belongs to one player: picking someone else drops it. */
function usePlayerProof() {
  const [player, setPlayerRaw] = useState("");
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [busy, setBusy] = useState(false);
  const setPlayer = (p: string) => {
    if (proof && p !== player) {
      void discardPaymentProof(proof.path).catch(() => {});
      setProof(null);
    }
    setPlayerRaw(p);
  };
  return { player, setPlayer, proof, setProof, busy, setBusy };
}

/** Team → Payments → Record a payment (money in). */
export function RecordPaymentForm({ teamId, players, inReview, today }: {
  teamId: string; players: RecordPlayer[]; inReview: Record<string, number[]>; today: string;
}) {
  const [how, setHow] = useState<"cash" | "upi">("cash");
  const s = usePlayerProof();
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? "the player";
  return (
    <ActionForm action={recordPayment} className={`${ui.card} space-y-3 p-4`} success="Payment recorded."
      confirm={(f) => recordCheck(f, { name, direction: "in", inReview })}>
      <input type="hidden" name="team" value={teamId} />
      <input type="hidden" name="direction" value="in" />
      <select name="player" className={ui.input} required value={s.player} onChange={(e) => s.setPlayer(e.target.value)} aria-label="Player">
        <option value="" disabled>Who paid?</option>
        {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <input name="amount" inputMode="decimal" placeholder="Amount, ₹" className={ui.input} required aria-label="Amount" />
      <HowPaid teamId={teamId} player={s.player} how={how} setHow={setHow} proof={s.proof} setProof={s.setProof} setBusy={s.setBusy} />
      <label className="block">
        <span className={ui.label}>Date received</span>
        <input name="date" type="date" defaultValue={today} max={today} className={ui.input} required aria-label="Date received" />
      </label>
      <SubmitButton pending="Saving…" disabled={s.busy}>Record payment</SubmitButton>
    </ActionForm>
  );
}

/** Pay players back → "Paid a different amount, or on another day?" (money out). */
export function RecordRefundForm({ teamId, players, today }: { teamId: string; players: RecordPlayer[]; today: string }) {
  const [how, setHow] = useState<"cash" | "upi">("upi");
  const s = usePlayerProof();
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? "the player";
  return (
    <ActionForm action={recordPayment} className="mt-3 space-y-3" success="Refund recorded."
      confirm={(f) => recordCheck(f, { name, direction: "out" })}>
      <input type="hidden" name="team" value={teamId} />
      <input type="hidden" name="direction" value="out" />
      <select name="player" className={ui.input} required value={s.player} onChange={(e) => s.setPlayer(e.target.value)} aria-label="Player paid back">
        <option value="" disabled>Who did you pay back?</option>
        {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <input name="amount" inputMode="decimal" placeholder="Amount, ₹" className={ui.input} required aria-label="Amount" />
      <HowPaid teamId={teamId} player={s.player} how={how} setHow={setHow} proof={s.proof} setProof={s.setProof} setBusy={s.setBusy} details={false} />
      <label className="block">
        <span className={ui.label}>Date</span>
        <input name="date" type="date" defaultValue={today} max={today} className={ui.input} required aria-label="Date" />
      </label>
      <SubmitButton pending="Saving…" disabled={s.busy}>Record refund</SubmitButton>
    </ActionForm>
  );
}
