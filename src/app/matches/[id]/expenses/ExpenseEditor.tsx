"use client";

import { Pending } from "@/components/forms";
import { useMemo, useRef, useState, useTransition } from "react";
import { Faces } from "@/components/Faces";
import { Fold } from "@/components/Fold";
import { BackspaceIcon, PeopleIcon } from "@/components/icons";
import { GlassTabs } from "@/components/GlassTabs";
import { Avatar } from "@/components/kit";
import { CATEGORY_META, type Category } from "@/components/icons";
import { ui } from "@/components/ui";
import { allocate, formatRupees, parseRupees, SplitError, type Adjustment } from "@/lib/money/split";
import { useSaveKey } from "@/components/useSaveKey";
import { saveExpense, type ExpensePayload } from "@/lib/actions/matches";
import { answerLost, OFFLINE, UNSURE, UNSURE_SAFE } from "@shared/errors";
import { padPress, perHead } from "@shared/match-view";
import { LIMITS } from "@shared/text-rules";
import { WAIVE_PICKS, waiverReasonProblem } from "@shared/waiver-reasons";
import type { Payer } from "@shared/payers";
import { ReasonPicker } from "@/components/ReasonPicker";
import { Tip } from "@/components/Tip";

type Mode = "none" | "fixed" | "waived" | "charged";
type SplitType = "all" | "selected" | "single";

export interface EditorPlayer {
  id: string;
  name: string;
  avatar?: string | null;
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

const SPLITS: { value: SplitType; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "selected", label: "Some players" },
  { value: "single", label: "One player" },
];

// Picking one of these on a new cost moves the split tab (owner, 10 Dec 2026), until the tab is picked by hand.
const TAB_FOR: Partial<Record<Category, SplitType>> = {
  ground: "all", balls: "all", umpire: "all", food: "selected", drinks: "selected",
};

const plural = (n: number) => `${n} player${n === 1 ? "" : "s"}`;

export function ExpenseEditor({
  matchId,
  teamId,
  roundingTo,
  players,
  payers,
  initial,
}: {
  matchId: string;
  teamId: string;
  roundingTo: string | null;
  players: EditorPlayer[];
  /** Who may have paid: the players, and a captain or treasurer who isn't playing. */
  payers: Payer[];
  initial: EditorInitial;
}) {
  const [amount, setAmount] = useState(initial.amount);
  const [category, setCategory] = useState<Category | null>(initial.expenseId ? initial.category : null);
  const [description, setDescription] = useState(initial.description);
  const [paidBy, setPaidBy] = useState(initial.paidBy);
  const [splitType, setSplitType] = useState<SplitType>(initial.splitType);
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.selected));
  const [adj, setAdj] = useState(initial.adjustments);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  // Reduce fee / Waive only on Everyone (owner, 10 Dec 2026). An older Some/One player cost that
  // already has one keeps it (and its dropdown) so editing it changes nothing by surprise.
  const legacy = useMemo(() => new Set(initial.splitType === "all" ? [] : Object.entries(initial.adjustments)
    .filter(([, a]) => a.mode === "fixed" || a.mode === "waived").map(([id]) => id)), [initial]);
  const [tabPicked, setTabPicked] = useState(!!initial.expenseId);
  const [dropped, setDropped] = useState(false);

  const amountPaise = parseRupees(amount) ?? 0;
  // What it was for and the amount come first, on one screen (owner, 25 Dec 2026): nothing is picked for a new cost, and "Next" waits
  // for both. The custom number pad is open for a new cost, and "Next" brings the details. Editing a cost starts on
  // the details; tapping the amount brings the pad back.
  const [pad, setPad] = useState(!initial.expenseId);
  const [phoneKeys, setPhoneKeys] = useState(false);
  const details = useRef<HTMLDivElement>(null);
  function next() {
    setPad(false);
    requestAnimationFrame(() => { details.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); });
  }
  const ready = amountPaise > 0 && category !== null;
  const press = (k: string) => setAmount((v) => padPress(v, k));
  const sharerIds = splitType === "all" ? players.map((p) => p.id) : players.filter((p) => selected.has(p.id)).map((p) => p.id);
  const byId = new Map(players.map((p) => [p.id, p]));

  // What is saved for a player. Reduce fee / Waive / Charge anyway only on Everyone (older costs keep theirs).
  function modeOf(id: string): Mode {
    const mode = adj[id]?.mode ?? "none";
    return splitType === "all" || legacy.has(id) ? mode : "none";
  }
  const showsOptions = (id: string) => splitType === "all" || legacy.has(id);

  // Same rules as the database: a match waiver ("Waive match fee") covers only Everyone costs,
  // unless this cost charges the player anyway (owner, 10 Dec 2026).
  function effective(id: string): Adjustment | undefined {
    const a = adj[id];
    const mode = modeOf(id);
    if (mode === "fixed") return { type: "fixed", amountPaise: parseRupees(a.fixed || "0") ?? 0 };
    if (mode === "waived") return { type: "waived" };
    if (mode === "none" && byId.get(id)?.waivedForMatch && splitType === "all") return { type: "waived" };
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
  const each = perHead(preview.shares);

  // One player paying for himself: nothing to split, so it isn't a match cost (owner, 10 Dec 2026).
  const selfPaid = splitType === "single" && sharerIds.length === 1 && sharerIds[0] === paidBy
    ? `${byId.get(paidBy)?.name ?? "This player"} paid for it himself, so there's nothing to split. No need to add it.` : null;

  // One line under the tabs saying what is about to happen (owner, 10 Dec 2026).
  const summary = (() => {
    if (!category) return "Pick what it was for, at the top";
    const what = CATEGORY_META[category].label;
    if (splitType === "single") {
      const who = byId.get(sharerIds[0] ?? "")?.name;
      if (!who) return `${what} | pick the player`;
      return amountPaise > 0 ? `${what} | ${formatRupees(amountPaise)} charged to ${who}` : `${what} | charged to ${who}`;
    }
    if (sharerIds.length === 0) return `${what} | tick who shares it`;
    const reduced = sharerIds.filter((id) => modeOf(id) === "fixed").length;
    const waived = sharerIds.filter((id) => effective(id)?.type === "waived").length;
    const extra = [reduced ? `${reduced} reduced` : "", waived ? `${waived} waived` : ""].filter(Boolean).join(", ");
    const money = amountPaise > 0 ? `${formatRupees(amountPaise)} ` : "";
    return `${what} | ${money}split between ${plural(sharerIds.length)}${extra ? ` (${extra})` : ""}`;
  })();

  function pickTab(value: SplitType) {
    setSplitType(value);
    if (value === "single" && selected.size !== 1) setSelected(new Set(selected.size ? [[...selected][0]] : []));
    // Leaving Everyone drops its reductions and waivers (old costs keep theirs).
    if (value !== "all") {
      const gone = Object.entries(adj).some(([id, a]) => (a.mode === "fixed" || a.mode === "waived") && !legacy.has(id));
      if (gone) setAdj((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => legacy.has(id))));
      setDropped(gone);
    } else setDropped(false);
  }

  function pickCategory(c: Category) {
    setCategory(c);
    const tab = TAB_FOR[c];
    if (!tabPicked && tab && tab !== splitType) pickTab(tab);
  }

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

  const saveKey = useSaveKey();
  function onSave() {
    setError(null);
    if (!category) return setError("Pick what it was for, at the top.");
    if (amountPaise <= 0) return setError("Enter the amount, like 1200.");
    if (!paidBy) return setError("Choose who paid for it.");
    if (splitType !== "all" && sharerIds.length === 0) return setError("Pick who this cost is for.");
    if (preview.problem) return setError(preview.problem);
    if (selfPaid) return setError(selfPaid);
    // Waive and Reduce fee need a real reason (the database checks too).
    for (const id of sharerIds) {
      const a = adj[id];
      if (modeOf(id) !== "fixed" && modeOf(id) !== "waived") continue;
      const problem = waiverReasonProblem(a.reason);
      if (problem) {
        const shares = document.querySelector<HTMLDetailsElement>("[data-testid=player-shares]");
        if (shares) shares.open = true;
        return setError(`${players.find((p) => p.id === id)?.name ?? "A player"}: ${problem}`);
      }
    }
    const sharers: ExpensePayload["sharers"] = sharerIds
      .map((id) => {
        const a = adj[id];
        const mode = modeOf(id);
        return {
          player_id: id,
          adjustment: mode,
          fixed_paise: mode === "fixed" ? parseRupees(a.fixed || "0") : null,
          reason: mode === "none" ? "" : a?.reason ?? "",
        };
      })
      .filter((s) => splitType !== "all" || s.adjustment !== "none");
    startSaving(async () => {
      if (navigator.onLine === false) return setError(OFFLINE);
      try {
        const result = await saveExpense({
          expenseId: initial.expenseId, matchId, teamId, amount, category, description, paidBy, splitType, sharers, saveKey: saveKey.now(),
        });
        if (result?.error === UNSURE) return setError(UNSURE_SAFE);
        saveKey.renew();
        if (result?.error) setError(result.error);
      } catch (e) {
        // The connection dropped: it may have been saved. The same number goes with the next try.
        if (answerLost(e)) return setError(UNSURE_SAFE);
        throw e;
      }
    });
  }

  // Who already pays less, or nothing: "Each player's share" opens by itself then (owner, 24 Dec 2026).
  const [sharesOpen] = useState(() => players.some((p) => p.waivedForMatch) || Object.keys(initial.adjustments).length > 0);

  // The amount with its commas; with the phone's own keyboard, just as typed (so its cursor never jumps).
  const [whole, ...rest] = amount.replace(/,/g, "").split(".");
  const written = phoneKeys || !amount ? amount : [whole ? Number(whole).toLocaleString("en-IN") : "", ...rest].join(".");

  // How large the amount is written, so a long one still fits a small phone.
  const fit = `${Math.round(840 / (0.58 * Math.max(1, written.length) + 0.6)) / 10}vw`;

  // One player's share, with Normal share / Reduce fee / Waive.
  const shareRow = (p: EditorPlayer) => {
    const a = adj[p.id] ?? { mode: "none" as Mode, fixed: "", reason: "" };
    const share = preview.shares?.get(p.id);
    return (
      <li key={p.id} className="py-3">
        <div className="flex items-center gap-3">
          <Avatar name={p.name} src={p.avatar} size={40} />
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{p.name}</p>
            {p.waivedForMatch && (
              <p className="text-sm text-gold-ink">{splitType !== "all" ? "Match fee waived | pays this cost" : "Match fee waived"}</p>
            )}
          </div>
          <span className={`numerals shrink-0 text-right text-lg font-semibold ${share === 0 ? "text-muted" : ""}`}>
            {share !== undefined ? formatRupees(share) : "–"}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-[3.25rem]">
          <select value={a.mode} onChange={(e) => setMode(p.id, e.target.value as Mode)}
            className="min-h-11 min-w-0 max-w-full rounded-xl border border-line bg-field px-2.5 py-1 text-sm" aria-label={`Fee for ${p.name}`}>
            <option value="none">{p.waivedForMatch && splitType === "all" ? "Waived (match fee)" : "Normal share"}</option>
            <option value="fixed">Reduce fee</option>
            <option value="waived">Waive</option>
            {p.waivedForMatch && splitType === "all" && <option value="charged">Charge anyway</option>}
          </select>
          {a.mode === "fixed" && (
            <span className="flex items-center gap-1.5 text-sm">
              {/* What he pays for this cost (not how much is taken off). */}
              Pays ₹
              <input inputMode="decimal" value={a.fixed} placeholder="300"
                onChange={(e) => setAdj((prev) => ({ ...prev, [p.id]: { ...a, fixed: e.target.value.replace(/[^0-9.]/g, "") } }))}
                className="min-h-11 w-20 rounded-xl border border-line bg-field px-2.5 py-1" aria-label={`What ${p.name} pays`} />
            </span>
          )}
          {(a.mode === "fixed" || a.mode === "waived") && (
            <ReasonPicker size="lg" picks={WAIVE_PICKS} value={a.reason} label={`Reason for ${p.name}`}
              onChange={(reason) => setAdj((prev) => ({ ...prev, [p.id]: { ...a, reason } }))} />
          )}
        </div>
      </li>
    );
  };
  // On Some players or One player only an older cost has these.
  const olderRows = splitType === "all" ? [] : players.filter((p) => selected.has(p.id) && showsOptions(p.id));
  const waivedButPays = splitType === "all" ? [] : players.filter((p) => selected.has(p.id) && p.waivedForMatch && !showsOptions(p.id));

  return (
    <div className="pb-3">
      <h2 className="mb-2.5 px-1.5 font-display text-xl font-[550] capitalize tracking-[-0.02em]">What was it for?</h2>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="What was it for?">
        {(Object.keys(CATEGORY_META) as Category[]).map((c) => {
          const Icon = CATEGORY_META[c].icon;
          const on = c === category;
          return (
            <button key={c} type="button" onClick={() => pickCategory(c)} aria-pressed={on}
              className={`flex min-h-[3.625rem] flex-col items-center justify-center gap-0.5 rounded-[1.125rem] border text-[13px] font-semibold transition active:scale-95 ${
                on ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink"}`}>
              <Icon size={22} />
              {CATEGORY_META[c].label}
            </button>
          );
        })}
      </div>
      {/* The amount: large, and in the middle. Its own invisible copy sets the width, so the ₹ stays beside it. */}
      <div className="mt-[1.125rem] px-1 text-center" onClick={() => { if (!phoneKeys) setPad(true); }}>
        <div className="flex items-baseline justify-center" style={{ fontSize: `min(${pad ? "3.5rem" : "4.625rem"}, ${fit})` }}>
          <span aria-hidden className="mr-[0.06em] translate-y-[-0.42em] text-[0.5em] font-light leading-none">₹</span>
          <span className="relative inline-grid leading-none">
            <span aria-hidden className="amount-hero invisible whitespace-pre !font-[250] [grid-area:1/1]">{written || "0"}</span>
            {/* The custom pad types here; with "Use phone keyboard" the phone's own keys do. */}
            <input id="amount" aria-label="Amount" inputMode={phoneKeys ? "decimal" : "none"} autoComplete="off" placeholder="0" value={written}
              size={1} onChange={(e) => setAmount(e.target.value.replace(phoneKeys ? /[^0-9.,]/g : /[^0-9.]/g, ""))}
              onKeyDown={(e) => { if (e.key === "Enter" && pad && ready) { e.preventDefault(); next(); } }}
              className="amount-hero absolute inset-0 w-full min-w-0 bg-transparent !font-[250] text-ink caret-ink outline-none focus-visible:outline-none placeholder:text-ink"
              autoFocus={!initial.expenseId} />
          </span>
        </div>
        <p className="mt-1.5 text-[17px] font-medium text-muted" aria-live="polite">
          {pad ? (
            amountPaise <= 0 ? "How much was it?" : !category ? "Now pick what it was for"
              : each !== null && splitType === "all" ? <>{CATEGORY_META[category].label}, <span className="numerals">{formatRupees(each)}</span> each if everyone shares</>
              : CATEGORY_META[category].label
          ) : <>{each !== null && <span className="numerals">{formatRupees(each)} each. </span>}{phoneKeys ? "" : "Tap the amount to change it"}</>}
        </p>
      </div>

      {pad && (
        <div className="mt-3.5" role="group" aria-label="Number pad">
          <div className="grid grid-cols-3 gap-2">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"].map((k) => (
              <button key={k} type="button" onClick={() => press(k)} aria-label={k === "back" ? "Delete" : k}
                className="card-surface numerals grid min-h-[3.25rem] place-items-center !rounded-3xl text-[1.6875rem] font-normal transition active:scale-95 active:opacity-70">
                {k === "back" ? <BackspaceIcon size={22} /> : k}
              </button>
            ))}
          </div>
          <button type="button" onClick={next} disabled={!ready} className={`${ui.button} mt-3`}>Next</button>
          <button type="button" onClick={() => { setPhoneKeys(true); setPad(false); requestAnimationFrame(() => document.getElementById("amount")?.focus()); }}
            className="mx-auto mt-2 block min-h-11 px-3 text-[15px] font-semibold text-muted underline decoration-ink/25 underline-offset-4">Use phone keyboard</button>
        </div>
      )}

      <div ref={details} tabIndex={-1} hidden={pad} className="outline-none" aria-label="Details" role="group">
        <div className="mt-[1.125rem]">
          <label htmlFor="note" className={ui.label}>Note (optional)</label>
          <input id="note" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={LIMITS.costDescription}
            placeholder="Lunch at the canteen" className={ui.input} />
        </div>
        <div className="mt-4">
          <label htmlFor="paidBy" className={ui.label}>Who paid for it?</label>
          <select id="paidBy" value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className={ui.select}>
            {!paidBy && <option value="" disabled>Choose who paid</option>}
            {payers.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <p className={`${ui.hint} mt-1.5`}>They'll be credited this amount, so the team pays them back.</p>
        </div>

        <div className="mt-7">
          <h2 className="mb-3 flex items-center px-1.5 font-display text-xl font-[550] capitalize tracking-[-0.02em]">Split between <Tip id="split" label="splitting" /></h2>
          <GlassTabs kind="buttons" label="Split between" value={splitType} options={SPLITS.map((s) => ({ id: s.value, label: s.label }))}
            onPick={(id) => { setTabPicked(true); pickTab(id as SplitType); }} />
          <p className={`${ui.hint} mt-3.5 text-center !text-[15px] text-balance`} data-testid="split-summary" aria-live="polite">{summary}</p>
          {selfPaid && <p className={`${ui.error} mt-3`} data-testid="self-paid">{selfPaid}</p>}
          {dropped && <p className="mt-2 text-center text-sm text-gold-ink">Reduced and waived fees only work on Everyone, so they were removed.</p>}
        </div>

        {splitType === "all" ? (
          <div className={`${ui.card} mt-4`}>
            <Fold icon={<PeopleIcon size={20} />} title="Each Player's Share" hint="Reduce or waive someone's fee" open={sharesOpen} testId="player-shares" bodyClassName="px-3.5">
              <ul className="divide-y divide-line">{players.map(shareRow)}</ul>
            </Fold>
          </div>
        ) : (
          <div className="mt-5">
            <Faces players={players} picked={selected} onToggle={toggle} name="sharer" one={splitType === "single"} listLabel="Who shares it?"
              label={(n) => `Include ${n}`}
              under={(id) => { const s = selected.has(id) ? preview.shares?.get(id) : undefined; return s === undefined ? null : formatRupees(s); }} />
            {waivedButPays.length > 0 && (
              <p className="mt-4 text-center text-sm text-gold-ink">Match fee waived, but pays this cost: {waivedButPays.map((p) => p.name).join(", ")}.</p>
            )}
            {olderRows.length > 0 && <ul className={`${ui.card} mt-4 divide-y divide-line px-4`}>{olderRows.map(shareRow)}</ul>}
          </div>
        )}

        <div className="mt-6 space-y-3">
          {preview.problem && <p className={ui.error}>{preview.problem}</p>}
          {error && !preview.problem && error !== selfPaid && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={onSave} disabled={saving} className={ui.button}>
            {saving ? <Pending>Saving…</Pending> : initial.expenseId ? "Save changes" : `Add ${amountPaise > 0 ? formatRupees(amountPaise) : "cost"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
