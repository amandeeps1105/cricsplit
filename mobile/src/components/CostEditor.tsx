import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import { LIMITS } from "@shared/text-rules";
import { WAIVE_PICKS, waiverReasonProblem } from "@shared/waiver-reasons";
import { padPress, perHead } from "@shared/match-view";
import { payersFor, type Payer } from "@shared/payers";
import { byPlayerOrder } from "@shared/player-order";
import { allocate, formatRupees, parseRupees, SplitError, type Adjustment } from "@shared/money/split";
import { useSaveKey } from "@/lib/save-key";
import { saveExpense, type ExpenseInput } from "@/lib/actions";
import { useColors } from "@/theme/colors";
import { tick } from "@/lib/haptics";
import { Fold, GlassTabs } from "./ground";
import { Faces } from "./match-kit";
import { font } from "@/theme/fonts";
import { BackspaceIcon, CATEGORY_META, ChevronDownIcon, PeopleIcon, type Category } from "./icons";
import { Avatar, Button, Card, ErrorText, Field, Hint, T } from "./pavilion";
import { InfoTip } from "./InfoTip";
import { ReasonPicker } from "./ReasonPicker";

type Mode = "none" | "fixed" | "waived" | "charged";
type SplitType = "all" | "selected" | "single";

export interface EditorPlayer { id: string; name: string; avatar?: string | null; waivedForMatch: boolean }
export interface EditorInitial {
  expenseId: string | null; amount: string; category: Category; description: string; paidBy: string; splitType: SplitType;
  selected: string[]; adjustments: Record<string, { mode: Mode; fixed: string; reason: string }>;
}

const SPLITS: { value: SplitType; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "selected", label: "Some players" },
  { value: "single", label: "One player" },
];

// Picking one of these on a new cost moves the split tab (owner, 10 Dec 2026, 4q), until the tab is picked by hand.
const TAB_FOR: Partial<Record<Category, SplitType>> = {
  ground: "all", balls: "all", umpire: "all", food: "selected", drinks: "selected",
};

const plural = (n: number) => `${n} player${n === 1 ? "" : "s"}`;

/** Add or change a cost (src/app/matches/[id]/expenses/ExpenseEditor.tsx): the same split rules as the database. */
export function CostEditor({ matchId, roundingTo, players, payers, initial, onSaved }: {
  matchId: string; roundingTo: string | null; players: EditorPlayer[]; payers: Payer[]; initial: EditorInitial; onSaved: () => Promise<unknown>;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [amount, setAmount] = useState(initial.amount);
  // Nothing is picked for a new cost: what it was for and the amount come first, and "Next" waits for both (owner, 25 Dec 2026).
  const [category, setCategory] = useState<Category | null>(initial.expenseId ? initial.category : null);
  const [description, setDescription] = useState(initial.description);
  const [paidBy, setPaidBy] = useState(initial.paidBy);
  const [pickPayer, setPickPayer] = useState(false);
  const [splitType, setSplitType] = useState<SplitType>(initial.splitType);
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.selected));
  const [adj, setAdj] = useState(initial.adjustments);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The number pad: open for a new cost, closed when editing one (tap the amount to open it).
  const [pad, setPad] = useState(!initial.expenseId);
  const [phoneKeys, setPhoneKeys] = useState(false);
  const [openMode, setOpenMode] = useState<string | null>(null);
  // Who already pays less, or nothing: "Each Player's Share" opens by itself then.
  const [sharesOpen, setSharesOpen] = useState(() => players.some((p) => p.waivedForMatch) || Object.keys(initial.adjustments).length > 0);
  // Reduce fee / Waive only on Everyone (4q). An older Some/One player cost that already has one keeps it
  // (and its dropdown), so editing it changes nothing by surprise.
  const legacy = useMemo(() => new Set(initial.splitType === "all" ? [] : Object.entries(initial.adjustments)
    .filter(([, a]) => a.mode === "fixed" || a.mode === "waived").map(([id]) => id)), [initial]);
  const [tabPicked, setTabPicked] = useState(!!initial.expenseId);
  const [dropped, setDropped] = useState(false);

  const amountPaise = parseRupees(amount) ?? 0;
  const sharerIds = splitType === "all" ? players.map((p) => p.id) : players.filter((p) => selected.has(p.id)).map((p) => p.id);
  const byId = new Map(players.map((p) => [p.id, p]));

  // What is saved for a player: Reduce fee / Waive / Charge anyway only on Everyone (older costs keep theirs).
  const modeOf = (id: string): Mode => {
    const mode = adj[id]?.mode ?? "none";
    return splitType === "all" || legacy.has(id) ? mode : "none";
  };
  const showsOptions = (id: string) => splitType === "all" || legacy.has(id);
  // Same rules as the database: "Waive match fee" covers only Everyone costs, unless this cost charges him anyway.
  const effective = (id: string): Adjustment | undefined => {
    const a = adj[id];
    const mode = modeOf(id);
    if (mode === "fixed") return { type: "fixed", amountPaise: parseRupees(a.fixed || "0") ?? 0 };
    if (mode === "waived") return { type: "waived" };
    if (mode === "none" && byId.get(id)?.waivedForMatch && splitType === "all") return { type: "waived" };
    return undefined;
  };
  const preview = (() => {
    if (amountPaise <= 0 || sharerIds.length === 0) return { shares: null as Map<string, number> | null, problem: null as string | null };
    try {
      const out = allocate(amountPaise, sharerIds.map((id) => ({ playerId: id, adjustment: effective(id) })), [roundingTo, paidBy]);
      return { shares: new Map(out.map((s) => [s.playerId, s.amountPaise])), problem: null };
    } catch (e) {
      return { shares: null, problem: e instanceof SplitError ? e.message : "Check the amounts." };
    }
  })();
  const each = perHead(preview.shares);

  // One player paying for himself: nothing to split, so it isn't a match cost (4s; the database refuses it too).
  const selfPaid = splitType === "single" && sharerIds.length === 1 && sharerIds[0] === paidBy
    ? `${byId.get(paidBy)?.name ?? "This player"} paid for it himself, so there's nothing to split. No need to add it.` : null;

  // One line under the tabs saying what is about to happen (4q, website ExpenseEditor).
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

  function pickCategory(k: Category) {
    setCategory(k);
    const tab = TAB_FOR[k];
    if (!tabPicked && tab && tab !== splitType) pickTab(tab);
  }

  function toggle(id: string) {
    if (splitType === "single") return setSelected(new Set([id]));
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }
  const setPlayer = (id: string, patch: Partial<{ mode: Mode; fixed: string; reason: string }>) =>
    setAdj((prev) => ({ ...prev, [id]: { mode: prev[id]?.mode ?? "none", fixed: prev[id]?.fixed ?? "", reason: prev[id]?.reason ?? "", ...patch } }));

  const saveKey = useSaveKey();
  async function save() {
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
      if (problem) { setSharesOpen(true); return setError(`${byId.get(id)?.name ?? "A player"}: ${problem}`); }
    }
    const sharers: ExpenseInput["sharers"] = sharerIds
      .map((id) => {
        const a = adj[id];
        const mode = modeOf(id);
        return { player_id: id, adjustment: mode, fixed_paise: mode === "fixed" ? parseRupees(a.fixed || "0") : null, reason: mode === "none" ? "" : a?.reason ?? "" };
      })
      .filter((s) => splitType !== "all" || s.adjustment !== "none");
    setSaving(true);
    const r = await saveExpense({ expenseId: initial.expenseId, matchId, amount, category, description, paidBy, splitType, sharers, saveKey: saveKey.now() });
    saveKey.after(r);
    if (r.error) {
      setSaving(false);
      return setError(r.error);
    }
    await onSaved();
    router.back();
  }

  const ready = amountPaise > 0 && category !== null;
  const payer = payers.find((p) => p.id === paidBy);
  // The amount with its commas; with the phone's own keyboard, just as typed.
  const [whole, ...rest] = amount.replace(/,/g, "").split(".");
  const written = phoneKeys || !amount ? amount : [whole ? Number(whole).toLocaleString("en-IN") : "", ...rest].join(".");
  // How large the amount is written, so a long one still fits.
  const size = Math.min(pad ? 56 : 74, (84 / (0.58 * Math.max(1, (written || "0").length) + 0.6)) * (Math.min(width, 470) / 100));
  const heading = (t: string, tip?: React.ReactNode) => (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10, paddingHorizontal: 6 }}>
      <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4, textTransform: "capitalize" }}>{t}</Text>
      {tip}
    </View>
  );
  const fieldBox = { minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, borderRadius: 18, paddingHorizontal: 16 } as const;

  // One player's share, with Normal share / Reduce fee / Waive.
  const shareRow = (p: EditorPlayer, i: number) => {
    const a = adj[p.id] ?? { mode: "none" as Mode, fixed: "", reason: "" };
    const share = preview.shares?.get(p.id);
    const matchWaived = p.waivedForMatch && splitType === "all";
    const modes: { v: Mode; t: string }[] = [
      { v: "none", t: matchWaived ? "Waived (match fee)" : "Normal share" }, { v: "fixed", t: "Reduce fee" }, { v: "waived", t: "Waive" },
      ...(matchWaived ? [{ v: "charged" as Mode, t: "Charge anyway" }] : []),
    ];
    return (
      <View key={p.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }} testID={`sharer-${p.id}`}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={p.name} src={p.avatar} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T style={{ fontFamily: font.semibold }}>{p.name}</T>
            {p.waivedForMatch && <T style={{ color: c.goldInk, fontSize: 14 }}>{splitType !== "all" ? "Match fee waived | pays this cost" : "Match fee waived"}</T>}
          </View>
          <T style={{ fontSize: 18, fontFamily: font.semibold, color: share === 0 ? c.muted : c.ink, fontVariant: ["tabular-nums"] }}>{share !== undefined ? formatRupees(share) : "–"}</T>
        </View>
        <View style={{ marginTop: 8, paddingLeft: 52, gap: 8 }}>
          <View style={{ alignSelf: "flex-start" }}>
            <Pressable onPress={() => setOpenMode(openMode === p.id ? null : p.id)} accessibilityRole="button" accessibilityLabel={`Fee for ${p.name}: ${modes.find((m) => m.v === a.mode)?.t}`}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.field }}>
              <Text style={{ color: c.ink, fontFamily: font.medium, fontSize: 14 }}>{modes.find((m) => m.v === a.mode)?.t}</Text>
              <ChevronDownIcon size={14} color={c.ink} />
            </Pressable>
            {openMode === p.id && (
              <View style={{ marginTop: 4, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
                {modes.map((m, mi) => (
                  <Pressable key={m.v} onPress={() => { setPlayer(p.id, { mode: m.v }); setOpenMode(null); }} accessibilityRole="button" accessibilityState={{ selected: a.mode === m.v }}
                    style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderTopWidth: mi ? 1 : 0, borderTopColor: c.line, backgroundColor: a.mode === m.v ? c.wash : "transparent" }}>
                    <Text style={{ color: c.ink, fontFamily: a.mode === m.v ? font.semibold : font.medium, fontSize: 14 }}>{m.t}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          {a.mode === "fixed" && (
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              {/* What he pays for this cost (not how much is taken off). */}
              <Text style={{ color: c.ink, fontSize: 14 }}>Pays ₹</Text>
              <TextInput value={a.fixed} onChangeText={(t) => setPlayer(p.id, { fixed: t.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" placeholder="300"
                placeholderTextColor={c.muted} accessibilityLabel={`What ${p.name} pays`}
                style={{ width: 80, minHeight: 44, borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingHorizontal: 10, backgroundColor: c.field, color: c.ink, fontFamily: font.medium }} />
            </View>
          )}
          {(a.mode === "fixed" || a.mode === "waived") && (
            <ReasonPicker picks={WAIVE_PICKS} value={a.reason} label={`Reason for ${p.name}`} onChange={(reason) => setPlayer(p.id, { reason })} />
          )}
        </View>
      </View>
    );
  };
  // On Some players or One player only an older cost has these.
  const olderRows = splitType === "all" ? [] : players.filter((p) => selected.has(p.id) && showsOptions(p.id));
  const waivedButPays = splitType === "all" ? [] : players.filter((p) => selected.has(p.id) && p.waivedForMatch && !showsOptions(p.id));

  return (
    <View testID="cost-editor">
      {heading("What was it for?")}
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }} accessibilityLabel="What was it for?">
        {(Object.keys(CATEGORY_META) as Category[]).map((k) => {
          const on = k === category;
          const Icon = CATEGORY_META[k].icon;
          return (
            <Pressable key={k} onPress={() => { tick(); pickCategory(k); }} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`cat-${k}`}
              style={({ pressed }) => ({ width: "23.5%", minHeight: 58, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: 18, borderWidth: 1,
                borderColor: on ? c.cta : c.line, backgroundColor: on ? c.cta : c.card, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
              <Icon size={22} color={on ? c.ctaInk : c.ink} />
              <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: 13 }}>{CATEGORY_META[k].label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* The amount: large, in the middle. */}
      <Pressable onPress={() => { if (!phoneKeys) setPad(true); }} accessibilityRole="button" accessibilityLabel={`Amount ${amount || "0"} rupees. Change`} testID="amount"
        style={{ marginTop: 18, alignItems: "center", paddingHorizontal: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "center" }}>
          <Text style={{ color: c.ink, fontFamily: font.light, fontSize: size * 0.5, marginTop: size * 0.12, marginRight: size * 0.06 }}>₹</Text>
          {phoneKeys ? (
            <TextInput value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.,]/g, ""))} keyboardType="decimal-pad" autoFocus placeholder="0"
              placeholderTextColor={c.ink} accessibilityLabel="Amount" testID="amount-input"
              style={{ minWidth: 40, color: c.ink, fontFamily: font.thin, fontSize: size, letterSpacing: -size * 0.04, padding: 0 }} />
          ) : (
            <Text maxFontSizeMultiplier={1} style={{ color: c.ink, fontFamily: font.thin, fontSize: size, lineHeight: size * 1.1, letterSpacing: -size * 0.04 }} testID="amount-text">{written || "0"}</Text>
          )}
        </View>
        <T accessibilityLiveRegion="polite" style={{ marginTop: 6, color: c.muted, fontSize: 17, fontFamily: font.medium, textAlign: "center" }}>
          {pad
            ? amountPaise <= 0 ? "How much was it?" : !category ? "Now pick what it was for"
              : each !== null && splitType === "all" ? `${CATEGORY_META[category].label}, ${formatRupees(each)} each if everyone shares` : CATEGORY_META[category].label
            : `${each !== null ? `${formatRupees(each)} each. ` : ""}${phoneKeys ? "" : "Tap the amount to change it"}`}
        </T>
      </Pressable>

      {pad && !phoneKeys && (
        <View style={{ marginTop: 14 }} accessibilityLabel="Number pad">
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"].map((k) => (
              <Pressable key={k} onPress={() => { tick(); setAmount((v) => padPress(v, k)); }} accessibilityRole="button" accessibilityLabel={k === "back" ? "Delete" : k} testID={`key-${k}`}
                style={({ pressed }) => ({ width: "32.3%", minHeight: 52, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.cardEdge,
                  backgroundColor: c.card1, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
                {k === "back" ? <BackspaceIcon size={22} color={c.ink} /> : <Text style={{ color: c.ink, fontFamily: font.regular, fontSize: 27 }}>{k}</Text>}
              </Pressable>
            ))}
          </View>
          <View style={{ marginTop: 12 }}><Button title="Next" disabled={!ready} onPress={() => setPad(false)} testID="pad-done" /></View>
          <Pressable onPress={() => { setPhoneKeys(true); setPad(false); }} accessibilityRole="button" hitSlop={6} style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", marginTop: 8 }}>
            <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15, textDecorationLine: "underline", textDecorationColor: c.line, textTransform: "capitalize" }}>Use phone keyboard</Text>
          </Pressable>
        </View>
      )}

      {!pad || phoneKeys ? (
        <View accessibilityLabel="Details">
          <View style={{ marginTop: 18 }}>
            <Field label="Note (optional)" value={description} onChangeText={setDescription} maxLength={LIMITS.costDescription} placeholder="Lunch at the canteen" testID="note" />
          </View>
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, marginBottom: 8, textTransform: "capitalize" }}>Who paid for it?</Text>
            <Pressable onPress={() => setPickPayer((v) => !v)} accessibilityRole="button" accessibilityLabel={`Who paid: ${payer?.name ?? "choose"}`} testID="paid-by"
              style={[fieldBox, { flexDirection: "row", alignItems: "center", gap: 10 }]}>
              <Text style={{ flex: 1, color: c.ink, fontSize: 17 }}>{payer?.name ?? "Choose who paid"}</Text>
              <ChevronDownIcon size={18} color={c.muted} />
            </Pressable>
            {pickPayer && (
              <View style={{ marginTop: 6, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
                {payers.map((p, i) => (
                  <Pressable key={p.id} onPress={() => { setPaidBy(p.id); setPickPayer(false); }} accessibilityRole="button" accessibilityState={{ selected: p.id === paidBy }}
                    style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: p.id === paidBy ? c.wash : "transparent" }}>
                    <Text style={{ color: c.ink, fontFamily: p.id === paidBy ? font.semibold : font.regular, fontSize: 16 }}>{p.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Hint style={{ marginTop: 6 }}>They'll be credited this amount, so the team pays them back.</Hint>
          </View>

          <View style={{ marginTop: 28 }}>
            {heading("Split between", <InfoTip id="split" label="splitting" />)}
            <GlassTabs items={SPLITS.map((x) => ({ id: x.value, label: x.label, testID: `split-${x.value}` }))} value={splitType}
              onChange={(v) => { setTabPicked(true); pickTab(v); }} />
            <T style={{ marginTop: 14, textAlign: "center", color: c.muted, fontSize: 15 }} testID="split-summary" accessibilityLiveRegion="polite">{summary}</T>
            {selfPaid ? <T style={{ marginTop: 12, color: c.owe, fontSize: 14 }} testID="self-paid">{selfPaid}</T> : null}
            {dropped ? <T style={{ marginTop: 8, textAlign: "center", color: c.goldInk, fontSize: 14 }}>Reduced and waived fees only work on Everyone, so they were removed.</T> : null}
          </View>

          {splitType === "all" ? (
            <Card style={{ marginTop: 16, overflow: "hidden" }}>
              <Fold icon={<PeopleIcon size={20} color={sharesOpen ? "#fff" : c.ink} />} title="Each Player's Share" hint="Reduce or waive someone's fee"
                open={sharesOpen} onToggle={() => setSharesOpen((v) => !v)} testID="player-shares">
                <View style={{ paddingHorizontal: 14 }}>{players.map(shareRow)}</View>
              </Fold>
            </Card>
          ) : (
            <View style={{ marginTop: 20 }}>
              <Faces players={players} picked={selected} onToggle={toggle} one={splitType === "single"} label={(n) => `Include ${n}`} testPrefix="sharer"
                under={(id) => { const x = selected.has(id) ? preview.shares?.get(id) : undefined; return x === undefined ? null : formatRupees(x); }} />
              {waivedButPays.length > 0 && (
                <T style={{ marginTop: 16, textAlign: "center", color: c.goldInk, fontSize: 14 }}>Match fee waived, but pays this cost: {waivedButPays.map((p) => p.name).join(", ")}.</T>
              )}
              {olderRows.length > 0 && <Card style={{ marginTop: 16, paddingHorizontal: 16 }}>{olderRows.map(shareRow)}</Card>}
            </View>
          )}

          <View style={{ marginTop: 24 }}>
            <ErrorText>{preview.problem ?? (error !== selfPaid ? error : null)}</ErrorText>
            <Button title={initial.expenseId ? "Save changes" : `Add ${amountPaise > 0 ? formatRupees(amountPaise) : "cost"}`} busyTitle="Saving…" busy={saving}
              onPress={save} testID="save-cost" />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** The editor's starting values (src/app/matches/[id]/expenses/load.ts). Null when the cost isn't on this match. */
export function editorFor(d: {
  myId: string | null; team: { captain_id: string; treasurer_id?: string | null }; roster: { player_id: string; full_name: string; avatar_url: string | null }[];
  participants: { player_id: string; waived: boolean }[];
  expenses: { id: string; amount_paise: number; category: string; description: string | null; paid_by: string; split_type: SplitType }[];
  shares: { expense_id: string; player_id: string; adjustment: string; fixed_paise?: number | null; adjustment_reason?: string | null }[];
}, expenseId: string | null) {
  const byId = new Map(d.roster.map((r) => [r.player_id, r]));
  const players: EditorPlayer[] = d.participants
    .map((p) => ({ id: p.player_id, name: byId.get(p.player_id)?.full_name ?? "Former player", avatar: byId.get(p.player_id)?.avatar_url, waivedForMatch: p.waived }))
    .sort(byPlayerOrder); // the order leftover rupees go out in, same as the database
  let initial: EditorInitial = {
    expenseId: null, amount: "", category: d.expenses.length === 0 ? "ground" : "food", description: "",
    paidBy: "", splitType: d.expenses.length === 0 ? "all" : "selected",
    selected: players.map((p) => p.id), adjustments: {},
  };
  if (expenseId) {
    const e = d.expenses.find((x) => x.id === expenseId);
    if (!e) return null;
    const ss = d.shares.filter((s) => s.expense_id === expenseId);
    initial = {
      expenseId, amount: String(e.amount_paise / 100), category: e.category as Category, description: e.description ?? "", paidBy: e.paid_by,
      splitType: e.split_type, selected: ss.map((s) => s.player_id),
      adjustments: Object.fromEntries(ss.filter((s) => s.adjustment !== "none").map((s) => [
        s.player_id, { mode: s.adjustment as Mode, fixed: s.fixed_paise != null ? String(s.fixed_paise / 100) : "", reason: s.adjustment_reason ?? "" },
      ])),
    };
  }
  const named = (id: string) => ({ id, name: byId.get(id)?.full_name ?? "Former player" });
  const { payers, start } = payersFor({
    playing: players, me: d.myId, saved: expenseId ? named(initial.paidBy) : null,
    managers: { captain: named(d.team.captain_id), treasurer: d.team.treasurer_id ? named(d.team.treasurer_id) : null },
  });
  initial.paidBy = start;
  return { players, payers, initial, roundingTo: d.team.captain_id };
}
