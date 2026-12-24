"use client";

import { useState } from "react";
import { CATEGORY_META, CheckIcon, type Category } from "@/components/icons";
import { MatchFields } from "@/components/MatchFields";
import { ui } from "@/components/ui";
import { formatRupees, parseRupees } from "@/lib/money/split";

type Cost = { id: string; category: Category; description: string | null; amount_paise: number };

/** "Repeat last match": the details, who played, and last match's costs. Only those ticked as playing can be picked as who paid. */
export function RepeatMatch({ costs, paidBy, ...fields }: Omit<Parameters<typeof MatchFields>[0], "onPicked" | "children"> & { costs: Cost[]; paidBy: string }) {
  const [playing, setPlaying] = useState<Set<string>>(new Set(fields.picker.initial));
  return (
    <MatchFields {...fields} onPicked={setPlaying}>
      <RepeatCosts costs={costs} players={fields.picker.players.filter((p) => playing.has(p.id))} paidBy={paidBy} />
    </MatchFields>
  );
}

/** The costs Everyone shared last time, to keep, change or untick before the match is created. */
function RepeatCosts({ costs, players, paidBy }: { costs: Cost[]; players: { id: string; name: string }[]; paidBy: string }) {
  const [payer, setPayer] = useState(paidBy);
  // The chosen payer was unticked: ask again, never quietly credit someone else.
  const chosen = players.some((p) => p.id === payer) ? payer : "";
  const [rows, setRows] = useState(costs.map((c) => ({ ...c, on: true, amount: String(c.amount_paise / 100) })));
  const change = (id: string, to: { on?: boolean; amount?: string }) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...to } : r)));
  const kept = rows.filter((r) => r.on);
  const total = kept.reduce((sum, r) => sum + (parseRupees(r.amount) ?? 0), 0);

  return (
    <section className="mt-7" aria-label="Costs from last match">
      <div className="mb-3 flex items-baseline justify-between gap-3 px-1.5">
        <h2 className="font-display text-xl font-[550] tracking-[-0.02em]">Costs from Last Match</h2>
        <p className="numerals text-lg font-semibold" data-testid="repeat-total" aria-live="polite">{formatRupees(total)}</p>
      </div>
      <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}>
        {rows.map((r, i) => {
          const label = r.description || CATEGORY_META[r.category].label;
          return (
            <li key={r.id} className={`flex items-center gap-3 py-3 ${r.on ? "" : "text-muted"}`}>
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 select-none">
                <input type="checkbox" name="cost" value={i} checked={r.on} onChange={() => change(r.id, { on: !r.on })}
                  className="peer sr-only" aria-label={`Include ${label}`} />
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${
                  r.on ? "bg-cta text-cta-ink" : "border-[1.5px] border-muted"}`}>
                  {r.on && <CheckIcon size={14} strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1 break-words font-semibold">{label}</span>
              </label>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="text-muted">₹</span>
                <input name={`cost-amount-${i}`} value={r.amount} onChange={(e) => change(r.id, { amount: e.target.value })} disabled={!r.on}
                  inputMode="decimal" autoComplete="off" aria-label={`Amount for ${label}`} className={`${ui.input} numerals !w-28 text-right disabled:opacity-50`} />
              </span>
              <input type="hidden" name={`cost-category-${i}`} value={r.category} />
              <input type="hidden" name={`cost-description-${i}`} value={r.description ?? ""} />
            </li>
          );
        })}
      </ul>
      {kept.length > 0 && (
        <div className="mt-4">
          <label htmlFor="paidBy" className={ui.label}>Who paid for these?</label>
          <select id="paidBy" name="paidBy" value={chosen} onChange={(e) => setPayer(e.target.value)} required className={ui.select}>
            {!chosen && <option value="" disabled>Choose who paid</option>}
            {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p className={`${ui.hint} mt-1.5`}>If different people paid, change it on each cost after you create the match.</p>
        </div>
      )}
      <p className={`${ui.hint} mt-3`}>Split between everyone who played. Waivers and reduced fees aren't copied.</p>
    </section>
  );
}
