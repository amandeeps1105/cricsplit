"use client";

import { useMemo, useState, useTransition } from "react";
import { BackspaceIcon } from "@/components/icons";
import { Avatar } from "@/components/kit";
import { CATEGORY_META, type Category } from "@/components/icons";
import { ui } from "@/components/ui";
import { allocate, formatRupees, parseRupees, SplitError, type Adjustment } from "@/lib/money/split";
import { saveExpense, type ExpensePayload } from "@/lib/actions/matches";

type Mode = "none" | "fixed" | "waived" | "charged";
type SplitType = "all" | "selected" | "single";

export interface EditorPlayer {
  id: string;
  name: string;
  waivedForMatch: boolean;
}

export interface EditorInitial {
  expenseId: string | null;
  amount: string;
  category: Category;
  description: string;
  paidBy: string;
  splitType: SplitType;
  selected: string[];
  adjustments: Record<string, { mode: Mode; fixed: string; reason: string }>;
}

const SPLITS: { value: SplitType; label: string; hint: string }[] = [
  { value: "all", label: "Everyone", hint: "Ground, balls, umpire" },
  { value: "selected", label: "Some players", hint: "Food, drinks" },
  { value: "single", label: "One player", hint: "Someone's extra" },
];

export function ExpenseEditor({
  matchId,
  teamId,
  roundingTo,
  players,
  initial,
}: {
  matchId: string;
  teamId: string;
  roundingTo: string | null;
  players: EditorPlayer[];
  initial: EditorInitial;
}) {
  const [amount, setAmount] = useState(initial.amount);
  const [category, setCategory] = useState<Category>(initial.category);
  const [description, setDescription] = useState(initial.description);
  const [paidBy, setPaidBy] = useState(initial.paidBy);
  const [splitType, setSplitType] = useState<SplitType>(initial.splitType);
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.selected));
  const [adj, setAdj] = useState(initial.adjustments);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const amountPaise = parseRupees(amount) ?? 0;
  // The custom number pad: open for a new cost, closed when editing one (tap the amount to open it).
  const [pad, setPad] = useState(!initial.expenseId);
  const [phoneKeys, setPhoneKeys] = useState(false);
  function press(k: string) {
    setAmount((v) => {
      if (k === "back") return v.slice(0, -1);
      if (k === ".") return v.includes(".") ? v : (v || "0") + ".";
      const [r, d] = v.split(".");
      if (d !== undefined && d.length >= 2) return v;     // paise: two digits at most
      if (d === undefined && r.replace(/^0+/, "").length >= 6) return v; // up to ₹9,99,999
      return v === "0" ? k : v + k;
    });
  }
  const sharerIds = splitType === "all" ? players.map((p) => p.id) : players.filter((p) => selected.has(p.id)).map((p) => p.id);
  const byId = new Map(players.map((p) => [p.id, p]));

  // Same rules as the database: a match waiver applies unless this expense
  // charges the player anyway, and never to a single-player extra.
  function effective(id: string): Adjustment | undefined {
    const a = adj[id];
    const mode = a?.mode ?? "none";
    if (mode === "fixed") return { type: "fixed", amountPaise: parseRupees(a.fixed || "0") ?? 0 };
    if (mode === "waived") return { type: "waived" };
    if (mode === "none" && byId.get(id)?.waivedForMatch && splitType !== "single") return { type: "waived" };
    return undefined;
  }

  const preview = useMemo(() => {
    if (amountPaise <= 0 || sharerIds.length === 0) return { shares: null as Map<string, number> | null, problem: null as string | null };
    try {
      const out = allocate(amountPaise, sharerIds.map((id) => ({ playerId: id, adjustment: effective(id) })), [roundingTo, paidBy]);
      return { shares: new Map(out.map((s) => [s.playerId, s.amountPaise])), problem: null };
    } catch (e) {
      return { shares: null, problem: e instanceof SplitError ? e.message : "Check the amounts." };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amountPaise, sharerIds.join(","), JSON.stringify(adj), paidBy, splitType, roundingTo]);

  // "₹409 each" on the amount card, when everyone paying pays the same (to the rupee).
  const perHead = (() => {
    const paying = preview.shares ? [...preview.shares.values()].filter((v) => v > 0) : [];
    if (paying.length < 2) return null;
    const lo = Math.min(...paying), hi = Math.max(...paying);
    return hi - lo < 100 ? Math.round((paying.reduce((t, v) => t + v, 0) / paying.length) / 100) * 100 : null;
  })();

  function toggle(id: string) {
    if (splitType === "single") {
      setSelected(new Set([id]));
      return;
    }
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setMode(id: string, mode: Mode) {
    setAdj((prev) => ({ ...prev, [id]: { mode, fixed: prev[id]?.fixed ?? "", reason: prev[id]?.reason ?? "" } }));
  }

  function onSave() {
    setError(null);
    if (amountPaise <= 0) return setError("Enter the amount, like 1200.");
    if (splitType !== "all" && sharerIds.length === 0) return setError("Pick who this cost is for.");
    if (preview.problem) return setError(preview.problem);
    const sharers: ExpensePayload["sharers"] = sharerIds
      .map((id) => {
        const a = adj[id];
        const mode = a?.mode ?? "none";
        return {
          player_id: id,
          adjustment: mode,
          fixed_paise: mode === "fixed" ? parseRupees(a.fixed || "0") : null,
          reason: mode === "none" ? "" : a?.reason ?? "",
        };
      })
      .filter((s) => splitType !== "all" || s.adjustment !== "none");
    startSaving(async () => {
      const result = await saveExpense({
        expenseId: initial.expenseId, matchId, teamId, amount, category, description, paidBy, splitType, sharers,
      });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="space-y-5 pb-4">
      {/* Amount: the scoreboard moment of this screen */}
      <div className="obs px-5 py-5 ring-white/40 transition focus-within:ring-2" onClick={() => { if (!phoneKeys) setPad(true); }}>
        <div className="flex items-center justify-between">
          <label htmlFor="amount" className="label-mono text-muted">Amount</label>
          {perHead !== null && <span className="label-mono text-muted">{formatRupees(perHead)} each</span>}
        </div>
        <div className="mt-2 flex items-baseline gap-1">
          <span className="amount-hero text-[1.9rem] text-muted">₹</span>
          {/* The custom pad types here; with "Use phone keyboard" the phone's own keys do. */}
          <input id="amount" inputMode={phoneKeys ? "decimal" : "none"} autoComplete="off" placeholder="0" value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ""))}
            className="amount-hero w-full bg-transparent text-[3.3rem] text-white caret-white outline-none focus-visible:outline-none placeholder:text-white/25"
            autoFocus={!initial.expenseId} />
        </div>
      </div>
      {pad && !phoneKeys && (
        <div className="-mt-2 rounded-3xl border border-line bg-card p-2" role="group" aria-label="Number pad">
          <div className="grid grid-cols-3 gap-1.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"].map((k) => (
              <button key={k} type="button" onClick={() => press(k)} aria-label={k === "back" ? "Delete" : k}
                className="grid h-12 place-items-center rounded-2xl font-display text-2xl font-normal text-ink transition active:scale-95 active:bg-wash">
                {k === "back" ? <BackspaceIcon size={22} /> : k}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 px-1.5 pb-1">
            <button type="button" onClick={() => { setPhoneKeys(true); setPad(false); requestAnimationFrame(() => document.getElementById("amount")?.focus()); }}
              className="min-h-10 text-sm font-semibold text-muted underline decoration-line underline-offset-4">Use phone keyboard</button>
            <button type="button" onClick={() => setPad(false)} className={`${ui.buttonSmallPrimary} min-h-10 px-6`}>Done</button>
          </div>
        </div>
      )}

      <div>
        <p className={ui.label}>What was it for?</p>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(CATEGORY_META) as Category[]).map((c) => {
            const Icon = CATEGORY_META[c].icon;
            const on = c === category;
            return (
              <button key={c} type="button" onClick={() => setCategory(c)} aria-pressed={on}
                className={`flex flex-col items-center gap-1 rounded-2xl border py-2.5 text-xs font-semibold transition ${
                  on ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink hover:bg-wash"
                }`}>
                <Icon size={22} />
                {CATEGORY_META[c].label}
              </button>
            );
          })}
        </div>
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200}
          placeholder="Note (optional), e.g. Lunch at the canteen" className={`${ui.input} mt-2`} aria-label="Note" />
      </div>

      <div>
        <label htmlFor="paidBy" className={ui.label}>Who paid for it?</label>
        <select id="paidBy" value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className={ui.input}>
          {players.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <p className={`${ui.hint} mt-1.5`}>They'll be credited this amount, so the team pays them back.</p>
      </div>

      <div>
        <p className={ui.label}>Split between</p>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-wash p-1">
          {SPLITS.map((s) => (
            <button key={s.value} type="button" aria-pressed={splitType === s.value}
              onClick={() => {
                setSplitType(s.value);
                if (s.value === "single" && selected.size !== 1) setSelected(new Set(selected.size ? [[...selected][0]] : []));
              }}
              className={`rounded-xl px-2 py-2 text-sm font-semibold transition ${
                splitType === s.value ? "bg-card text-ink shadow-sm" : "text-muted"
              }`}>
              {s.label}
            </button>
          ))}
        </div>
        <p className={`${ui.hint} mt-1.5`}>{SPLITS.find((s) => s.value === splitType)?.hint}</p>
      </div>

      <ul className={`${ui.card} divide-y divide-line`}>
        {players.map((p) => {
          const included = splitType === "all" || selected.has(p.id);
          const a = adj[p.id] ?? { mode: "none" as Mode, fixed: "", reason: "" };
          const share = preview.shares?.get(p.id);
          return (
            <li key={p.id} className={`px-3.5 py-3 ${included ? "" : "opacity-55"}`}>
              <div className="flex items-center gap-3">
                {splitType !== "all" && (
                  <input type={splitType === "single" ? "radio" : "checkbox"} name="sharer" checked={selected.has(p.id)}
                    onChange={() => toggle(p.id)} className="h-5 w-5 accent-outfield" aria-label={`Include ${p.name}`} />
                )}
                <Avatar name={p.name} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{p.name}</p>
                  {p.waivedForMatch && <p className="text-xs text-gold-ink">Waived for this match</p>}
                </div>
                <span className={`numerals w-20 text-right text-lg font-bold ${share === 0 ? "text-muted" : ""}`}>
                  {included && share !== undefined ? formatRupees(share) : included ? "–" : ""}
                </span>
              </div>
              {included && (
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-[46px]">
                  <select value={a.mode} onChange={(e) => setMode(p.id, e.target.value as Mode)}
                    className="rounded-xl border border-line bg-card px-2 py-1 text-sm" aria-label={`Fee for ${p.name}`}>
                    <option value="none">{p.waivedForMatch && splitType !== "single" ? "Waived (match)" : "Normal share"}</option>
                    <option value="fixed">Reduce fee</option>
                    <option value="waived">Waive</option>
                    {p.waivedForMatch && splitType !== "single" && <option value="charged">Charge anyway</option>}
                  </select>
                  {a.mode === "fixed" && (
                    <span className="flex items-center gap-1 text-sm">
                      ₹
                      <input inputMode="decimal" value={a.fixed} placeholder="300"
                        onChange={(e) => setAdj((prev) => ({ ...prev, [p.id]: { ...a, fixed: e.target.value.replace(/[^0-9.]/g, "") } }))}
                        className="w-20 rounded-xl border border-line px-2 py-1" aria-label={`Reduced fee for ${p.name}`} />
                    </span>
                  )}
                  {(a.mode === "fixed" || a.mode === "waived") && (
                    <input value={a.reason} maxLength={100} placeholder="Reason (optional)"
                      onChange={(e) => setAdj((prev) => ({ ...prev, [p.id]: { ...a, reason: e.target.value } }))}
                      className="min-w-0 flex-1 rounded-xl border border-line px-2 py-1 text-sm" aria-label={`Reason for ${p.name}`} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {preview.problem && <p className={ui.error}>{preview.problem}</p>}
      {error && !preview.problem && <p className={ui.error} role="alert">{error}</p>}

      <button type="button" onClick={onSave} disabled={saving} className={ui.button}>
        {saving ? "Saving…" : initial.expenseId ? "Save changes" : `Add ${amountPaise > 0 ? formatRupees(amountPaise) : "cost"}`}
      </button>
    </div>
  );
}
