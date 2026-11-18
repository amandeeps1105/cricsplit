"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addAdjustment } from "@/lib/actions/adjustments";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { CATEGORY_META, type Category } from "@/components/icons";
import { formatRupees, parseRupees } from "@/lib/money/split";
import { useRefreshOnOk } from "@/components/useRefreshOnOk";
import { toast } from "@/components/Toaster";

type Player = { player_id: string; name: string; waived: boolean };

/**
 * The captain adds an extra cost or a refund to an archived match. An extra cost
 * bigger than the whole match cost first shows what each player would pay, to
 * catch a typo, and then waits 48 hours for players to question it.
 */
export function AdjustmentForm({ matchId, players, people, collectorId, originalTotal }: {
  matchId: string;
  /** Who played this match. */
  players: Player[];
  /** Team members who could have paid or received the money. */
  people: { player_id: string; name: string }[];
  collectorId: string;
  originalTotal: number;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(addAdjustment, {});
  const [kind, setKind] = useState<"extra" | "refund">("extra");
  const [who, setWho] = useState<"all" | "some">("all");
  const [picked, setPicked] = useState(() => new Set(players.filter((p) => !p.waived).map((p) => p.player_id)));
  const [amountText, setAmountText] = useState("");
  const [check, setCheck] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const confirm = useRef<HTMLInputElement>(null);
  useRefreshOnOk(state);
  useEffect(() => {
    if (!state.ok) return;
    toast(kind === "extra" ? "Extra cost added. Players are told on WhatsApp." : "Refund added. Players are told on WhatsApp.");
    setOpen(false);
    setCheck(null);
    setAmountText("");
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const sharers = who === "all" ? players.filter((p) => !p.waived).length : picked.size;
  const amount = parseRupees(amountText) ?? 0;
  const big = kind === "extra" && amount > originalTotal;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={ui.buttonSmall}>Add adjustment</button>
    );
  }

  return (
    <form ref={form} action={action} className={`${ui.card} mt-3 space-y-4 p-4`}
      onSubmit={(e) => {
        // The typo check: a big extra cost is shown per player first.
        if (big && confirm.current?.value !== "1") {
          e.preventDefault();
          const each = sharers ? Math.round(amount / 100 / sharers) * 100 : amount;
          setCheck(`Each of ${sharers} player${sharers === 1 ? "" : "s"} will pay about ${formatRupees(each)} more. That's more than the whole match cost (${formatRupees(originalTotal)}). Is this right?`);
        }
      }}>
      <input type="hidden" name="match" value={matchId} />
      <input ref={confirm} type="hidden" name="confirm" value="0" />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="who" value={who} />

      <fieldset>
        <legend className={ui.label}>What is it?</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {(["extra", "refund"] as const).map((k) => (
            <label key={k} className={`cursor-pointer rounded-2xl border px-3 py-2.5 text-sm ${kind === k ? "border-outfield bg-turf font-semibold text-pitch" : "border-line"}`}>
              <input type="radio" className="sr-only" checked={kind === k} onChange={() => { setKind(k); setCheck(null); }} />
              {k === "extra" ? "Extra cost" : "Refund"}
              <span className="block text-xs font-normal text-muted">{k === "extra" ? "Something you forgot to add" : "Money given back to the team"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label htmlFor="adj-amount" className={ui.label}>Amount (₹)</label>
          <input id="adj-amount" name="amount" inputMode="numeric" required value={amountText}
            onChange={(e) => { setAmountText(e.target.value.replace(/[^\d]/g, "")); setCheck(null); }}
            className={`${ui.input} numerals`} placeholder="600" />
        </div>
        <div>
          <label htmlFor="adj-category" className={ui.label}>For</label>
          <select id="adj-category" name="category" defaultValue={kind === "refund" ? "ground" : "balls"} className={ui.input}>
            {(Object.keys(CATEGORY_META) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="adj-reason" className={ui.label}>Reason (players see this)</label>
        <input id="adj-reason" name="reason" required minLength={3} maxLength={200} className={ui.input}
          placeholder={kind === "extra" ? "Balls, forgot to add" : "Ground refunded part of the fee"} />
      </div>

      <div>
        <label htmlFor="adj-paid" className={ui.label}>{kind === "extra" ? "Who paid for it?" : "Who received the money?"}</label>
        <select id="adj-paid" name="paid_by" defaultValue={collectorId} className={ui.input}>
          {people.map((p) => <option key={p.player_id} value={p.player_id}>{p.name}</option>)}
        </select>
      </div>

      <fieldset>
        <legend className={ui.label}>Who shares it?</legend>
        <div className="space-y-1.5 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={who === "all"} onChange={() => setWho("all")} />
            Everyone who played ({players.filter((p) => !p.waived).length}). Waived players don&apos;t share it.
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={who === "some"} onChange={() => setWho("some")} />
            Only some players
          </label>
        </div>
        {who === "some" && (
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm">
            {players.map((p) => (
              <label key={p.player_id} className="flex items-center gap-2 rounded-xl border border-line px-2.5 py-2">
                <input type="checkbox" name="players" value={p.player_id} checked={picked.has(p.player_id)}
                  onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(p.player_id); else n.delete(p.player_id); return n; })} />
                <span className="truncate">{p.name}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {big && !check && (
        <p className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
          That&apos;s more than the whole match cost, so players get 48 hours to question it before it counts.
        </p>
      )}
      {check && (
        <div className="rounded-2xl border border-gold-line bg-gold-soft p-3.5 text-sm text-gold-ink" role="alert">
          <p className="font-semibold">{check}</p>
          <div className="mt-3 flex gap-2">
            <SubmitButton className={ui.buttonSmallPrimary} pending="Adding…" onClick={() => { if (confirm.current) confirm.current.value = "1"; }}>
              Yes, add it
            </SubmitButton>
            <button type="button" onClick={() => setCheck(null)} className={ui.buttonSmall}>Fix the amount</button>
          </div>
        </div>
      )}
      {state.error && <p className={ui.error} role="alert">{state.error}</p>}

      {!check && (
        <div className="flex items-center gap-3">
          <SubmitButton className={ui.buttonSmallPrimary} pending="Adding…">{kind === "extra" ? "Add extra cost" : "Add refund"}</SubmitButton>
          <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-muted">Cancel</button>
        </div>
      )}
    </form>
  );
}
