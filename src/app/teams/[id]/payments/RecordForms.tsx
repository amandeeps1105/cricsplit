"use client";

import { useState } from "react";
import { ActionForm, type ConfirmSpec } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { GlassTabs } from "@/components/GlassTabs";
import { ProofPicker, type PickedProof } from "@/components/ProofPicker";
import { ui } from "@/components/ui";
import { discardPaymentProof, recordDoubts, recordPayment } from "@/lib/actions/payments";
import { doubtText } from "@shared/doubts";
import { formatRupees, parseRupees } from "@shared/money/split";
import { HINTS, LIMITS } from "@shared/text-rules";
import { matchLabel, whereItGoes, type OpenDue } from "@shared/record";

// Shared with the app (shared/record.ts): what a player still owes per match, the match label, where money goes.
export { matchLabel, whereItGoes, type OpenDue } from "@shared/record";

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
  dues?: OpenDue[];
  /** Pay-back: which match(es) it's for ("For vs Lions, 4 Dec"). */
  forText?: string | null;
}): ConfirmSpec | null {
  const player = String(form.get("player") ?? "");
  const amount = parseRupees(String(form.get("amount") ?? ""));
  if (!player || !amount || amount <= 0) return null; // let the form say what's missing
  const upi = form.get("method") === "upi";
  const who = opts.name(player);
  const first = who.split(" ")[0];
  const proof = upi
    ? (form.get("proof") ? (opts.direction === "out" ? `, screenshot added (it goes to ${who.split(" ")[0]} on WhatsApp)` : ", screenshot added") : ", no screenshot")
    : "";
  const same = opts.direction === "in" && (opts.inReview?.[player] ?? []).includes(amount);
  // Which match(es) it clears, and a heads-up when that isn't the match picked.
  const mine = (opts.dues ?? []).filter((d) => d.player_id === player);
  const goes = opts.direction === "in" && mine.length ? whereItGoes(mine, amount) : null;
  const picked = String(form.get("for_match") ?? "");
  const pickedDue = mine.find((d) => d.match_id === picked);
  const pickedTake = goes?.parts.find((p) => p.due.match_id === picked)?.take ?? 0;
  const older = goes?.parts.filter((p) => p.due.match_id !== picked && p.due.ord < (pickedDue?.ord ?? 0)) ?? [];
  const elsewhere = pickedDue && pickedTake < pickedDue.left_paise && older.length
    ? `${first} also owes for older matches, so this clears ${older.map((p) => matchLabel(p.due)).join(" and ")} first. `
      + `${matchLabel(pickedDue)} will still show ${formatRupees(pickedDue.left_paise - pickedTake)} left.`
    : null;
  const sameText = same
    ? `${first} already submitted ${formatRupees(amount)} that's waiting for approval. If it's the same money, go back and approve that one instead.`
    : null;
  return opts.direction === "in"
    ? {
        title: "Check before you record",
        body: (
          <>
            <p><b className="numerals">{formatRupees(amount)}</b> from <b>{who}</b>, paid by <b>{upi ? "UPI" : "cash"}</b>{proof}.</p>
            {goes && goes.parts.length > 0 && (
              <p data-testid="counts-for">
                Counts for: {goes.parts.map((p) => `${matchLabel(p.due)} (${formatRupees(p.take)})`).join(", ")}
                {goes.extra > 0 ? `, and ${formatRupees(goes.extra)} more than ${first} owes, kept as credit for his next matches` : ""}.
              </p>
            )}
            <p className="text-muted">This is approved straight away and comes off what {first} owes. Are the player, amount and method right?</p>
          </>
        ),
        warning: [elsewhere, sameText].filter(Boolean).join(" ") || null,
        yes: "Yes, record it",
        done: { title: "Payment Recorded", line: `${formatRupees(amount)} from ${who}` },
      }
    : {
        title: "Check before you record",
        body: (
          <>
            <p><b className="numerals">{formatRupees(amount)}</b> paid back to <b>{who}</b> by <b>{upi ? "UPI" : "cash"}</b>{proof}.</p>
            {opts.forText && <p data-testid="payback-for-check">{opts.forText}.</p>}
            <p className="text-muted">It&apos;s saved straight away. Are the player, amount and method right?</p>
          </>
        ),
        yes: "Yes, record it",
        done: { title: "Pay-Back Recorded", line: `${formatRupees(amount)} to ${who}` },
      };
}

/**
 * Cash | UPI, and for UPI the screenshot (for this player) and details line. Money in: the
 * screenshot is optional. Paying back (`payBack`, 11 Dec 2026): required, and sent to the player.
 */
function HowPaid({ teamId, player, playerName, how, setHow, proof, setProof, setBusy, details = true, payBack = false }: {
  teamId: string; player: string; playerName?: string; how: "cash" | "upi"; setHow: (h: "cash" | "upi") => void;
  proof: PickedProof | null; setProof: (p: PickedProof | null) => void; setBusy: (b: boolean) => void; details?: boolean;
  payBack?: boolean;
}) {
  return (
    <>
      <input type="hidden" name="method" value={how} />
      <input type="hidden" name="proof" value={how === "upi" && proof ? proof.path : ""} />
      <GlassTabs kind="radio" label="How was it paid?" value={how} options={[{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }]}
        onPick={(h) => setHow(h as "cash" | "upi")} />
      {how === "upi" && (
        <>
          {player ? (
            <div>
              <ProofPicker teamId={teamId} forPlayer={player} value={proof} onChange={(p) => setProof(p)} onUploading={setBusy}
                label={payBack ? "Add the UPI screenshot" : "Add payment screenshot (optional)"} />
              {payBack ? (
                <p className={`${ui.hint} mt-1.5`} data-testid="payback-screenshot-hint">
                  {proof ? "" : "Needed for a UPI pay-back. "}It will also be sent to {playerName?.split(" ")[0] || "the player"} on WhatsApp.
                </p>
              ) : (
                !proof && <p className={`${ui.hint} mt-1.5`}>The screenshot the player sent you, if you have one.</p>
              )}
            </div>
          ) : (
            <p className={ui.hint}>
              {payBack ? "Pick the player first, then add the screenshot of the UPI payment you sent." : "Pick the player first to add their payment screenshot (optional)."}
            </p>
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
  /** Saved: start empty, and leave the screenshot alone (it belongs to the payment now). */
  const clear = () => { setPlayerRaw(""); setProof(null); };
  return { player, setPlayer, proof, setProof, busy, setBusy, clear };
}

/** UPI with a screenshot or a UTR in the details: has that payment been used already? (2 Jan 2027) */
function usedTwice(teamId: string, form: FormData, name: (id: string) => string): Promise<string | null> | undefined {
  const player = String(form.get("player") ?? ""), proof = String(form.get("proof") ?? ""), note = String(form.get("note") ?? "");
  if (form.get("method") !== "upi" || (!proof && !/\d{12}/.test(note))) return undefined;
  return recordDoubts(teamId, player, proof, note).then((d) => doubtText(d, { who: name(player), recording: true }));
}

/**
 * Team → Payments → Record a payment (money in). "For which match?" (option A, 5 Dec): narrows the
 * players to those who owe for it and fills in what's left; the money still clears the oldest
 * unpaid match first, and the check box says where it goes.
 */
export function RecordPaymentForm({ teamId, players, inReview, dues, today }: {
  teamId: string; players: RecordPlayer[]; inReview: Record<string, number[]>; dues: OpenDue[]; today: string;
}) {
  const [how, setHow] = useState<"cash" | "upi">("cash");
  const [forMatch, setForMatch] = useState("");
  const [amount, setAmount] = useState("");
  const s = usePlayerProof();
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? "the player";
  // Matches still owed, newest first, with the total left and how many players.
  const matches = [...new Map(dues.map((d) => [d.match_id, d])).values()].map((m) => {
    const rows = dues.filter((d) => d.match_id === m.match_id);
    return { ...m, left: rows.reduce((t, d) => t + d.left_paise, 0), count: rows.length };
  });
  const forRows = forMatch ? dues.filter((d) => d.match_id === forMatch) : [];
  const shown = forMatch ? players.filter((p) => forRows.some((d) => d.player_id === p.id)) : players;
  const pickPlayer = (id: string) => {
    s.setPlayer(id);
    const due = forRows.find((d) => d.player_id === id);
    if (due) setAmount((due.left_paise / 100).toString());
  };
  const pickMatch = (id: string) => {
    setForMatch(id);
    if (id && s.player && !dues.some((d) => d.match_id === id && d.player_id === s.player)) { s.setPlayer(""); setAmount(""); }
    const due = dues.find((d) => d.match_id === id && d.player_id === s.player);
    if (due) setAmount((due.left_paise / 100).toString());
  };
  return (
    <ActionForm once action={recordPayment} className="space-y-4" success="Payment recorded."
      onResult={(r) => { if (r.ok) { s.clear(); setAmount(""); setForMatch(""); } }}
      confirm={(f) => {
        const spec = recordCheck(f, { name, direction: "in", inReview, dues });
        const later = spec ? usedTwice(teamId, f, name) : undefined;
        return spec && later ? { ...spec, later } : spec;
      }}>
      <input type="hidden" name="team" value={teamId} />
      <input type="hidden" name="direction" value="in" />
      {matches.length > 0 && (
        <label className="block">
          <span className={ui.label}>For which match?</span>
          <select name="for_match" className={ui.select} value={forMatch} onChange={(e) => pickMatch(e.target.value)} aria-label="For which match?">
            <option value="">Any match (clears the oldest first)</option>
            {matches.map((m) => (
              <option key={m.match_id} value={m.match_id}>
                {matchLabel(m)} | {formatRupees(m.left)} left ({m.count} {m.count === 1 ? "player" : "players"})
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block">
        <span className={ui.label}>Who paid?</span>
        <select name="player" className={ui.select} required value={s.player} onChange={(e) => pickPlayer(e.target.value)} aria-label="Player">
        <option value="" disabled>Choose a player</option>
        {shown.map((p) => {
          const due = forRows.find((d) => d.player_id === p.id);
          return (
            <option key={p.id} value={p.id}>
              {due
                ? `${p.name}, owes ${formatRupees(due.left_paise)} for this match${due.review_paise ? `, ${formatRupees(due.review_paise)} In Review` : ""}`
                : p.label}
            </option>
          );
        })}
        </select>
      </label>
      {forMatch && <p className={`${ui.hint} !-mt-2`}>Only players who still owe for this match. Someone else? Pick &ldquo;Any match&rdquo;.</p>}
      <div className="grid grid-cols-1 gap-x-2.5 gap-y-4 min-[350px]:grid-cols-2 [&>*]:min-w-0">
        <label className="block">
          <span className={ui.label}>Amount, ₹</span>
          <input name="amount" inputMode="decimal" placeholder="300" className={ui.input} required aria-label="Amount"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="block">
          <span className={ui.label}>Date received</span>
          <input name="date" type="date" defaultValue={today} max={today} className={ui.input} required aria-label="Date received" />
        </label>
      </div>
      <HowPaid teamId={teamId} player={s.player} how={how} setHow={setHow} proof={s.proof} setProof={s.setProof} setBusy={s.setBusy} />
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
    <ActionForm once action={recordPayment} className="space-y-4" success="Refund recorded."
      onResult={(r) => { if (r.ok) s.clear(); }}
      confirm={(f) => recordCheck(f, { name, direction: "out" })}>
      <input type="hidden" name="team" value={teamId} />
      <input type="hidden" name="direction" value="out" />
      <label className="block">
        <span className={ui.label}>Who did you pay back?</span>
        <select name="player" className={ui.select} required value={s.player} onChange={(e) => s.setPlayer(e.target.value)} aria-label="Player paid back">
          <option value="" disabled>Choose a player</option>
          {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-1 gap-x-2.5 gap-y-4 min-[350px]:grid-cols-2 [&>*]:min-w-0">
        <label className="block">
          <span className={ui.label}>Amount, ₹</span>
          <input name="amount" inputMode="decimal" placeholder="300" className={ui.input} required aria-label="Amount" />
        </label>
        <label className="block">
          <span className={ui.label}>Date</span>
          <input name="date" type="date" defaultValue={today} max={today} className={ui.input} required aria-label="Date" />
        </label>
      </div>
      <HowPaid teamId={teamId} player={s.player} playerName={name(s.player)} how={how} setHow={setHow} proof={s.proof}
        setProof={s.setProof} setBusy={s.setBusy} details={false} payBack />
      <SubmitButton pending="Saving…" disabled={s.busy || (how === "upi" && !s.proof)}>Record refund</SubmitButton>
    </ActionForm>
  );
}
