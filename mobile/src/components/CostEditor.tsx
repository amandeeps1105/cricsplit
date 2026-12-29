import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { LIMITS } from "@shared/text-rules";
import { WAIVE_PICKS, waiverReasonProblem } from "@shared/waiver-reasons";
import { padPress, perHead } from "@shared/match-view";
import { payersFor, type Payer } from "@shared/payers";
import { byPlayerOrder } from "@shared/player-order";
import { allocate, formatRupees, parseRupees, SplitError, type Adjustment } from "@shared/money/split";
import { useSaveKey } from "@/lib/save-key";
import { saveExpense, type ExpenseInput } from "@/lib/actions";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { BackspaceIcon, CATEGORY_META, CheckIcon, ChevronDownIcon, type Category } from "./icons";
import { Avatar, Button, ErrorText, Hint, LabelMono, ObsCard, T } from "./pavilion";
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
  const [amount, setAmount] = useState(initial.amount);
  const [category, setCategory] = useState<Category>(initial.category);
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
      if (problem) return setError(`${byId.get(id)?.name ?? "A player"}: ${problem}`);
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

  const label = (t: string) => <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize", marginBottom: 8 }}>{t}</Text>;
  const payer = payers.find((p) => p.id === paidBy);

  return (
    <View style={{ gap: 20 }} testID="cost-editor">
      <Pressable onPress={() => { if (!phoneKeys) setPad(true); }} accessibilityRole="button" accessibilityLabel={`Amount ${amount || "0"} rupees. Change`} testID="amount">
        <ObsCard overlap={false}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <LabelMono color={obs.muted}>Amount</LabelMono>
            {each !== null && <LabelMono color={obs.muted}>{formatRupees(each)} each</LabelMono>}
          </View>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4, marginTop: 8 }}>
            <Text style={{ color: obs.muted, fontFamily: font.light, fontSize: 30 }}>₹</Text>
            {phoneKeys ? (
              <TextInput value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.,]/g, ""))} keyboardType="decimal-pad" autoFocus placeholder="0"
                placeholderTextColor="rgba(255,255,255,0.25)" accessibilityLabel="Amount" testID="amount-input"
                style={{ flex: 1, color: "#fff", fontFamily: font.light, fontSize: 53, letterSpacing: -1.5, padding: 0 }} />
            ) : (
              <Text style={{ color: amount ? "#fff" : "rgba(255,255,255,0.25)", fontFamily: font.light, fontSize: 53, letterSpacing: -1.5 }} testID="amount-text">{amount || "0"}</Text>
            )}
          </View>
        </ObsCard>
      </Pressable>
      {pad && !phoneKeys && (
        <View style={{ marginTop: -8, borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 8 }} accessibilityLabel="Number pad">
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"].map((k) => (
              <Pressable key={k} onPress={() => setAmount((v) => padPress(v, k))} accessibilityRole="button" accessibilityLabel={k === "back" ? "Delete" : k} testID={`key-${k}`}
                style={({ pressed }) => ({ width: "33.33%", height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.wash : "transparent" })}>
                {k === "back" ? <BackspaceIcon size={22} color={c.ink} /> : <Text style={{ color: c.ink, fontFamily: font.regular, fontSize: 24 }}>{k}</Text>}
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 6, paddingBottom: 4, marginTop: 6 }}>
            <Pressable onPress={() => { setPhoneKeys(true); setPad(false); }} accessibilityRole="button" hitSlop={6}>
              <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline", textDecorationColor: c.line, textTransform: "capitalize" }}>Use phone keyboard</Text>
            </Pressable>
            <Pressable onPress={() => setPad(false)} accessibilityRole="button" testID="pad-done"
              style={{ minHeight: 40, paddingHorizontal: 24, borderRadius: 999, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: c.ctaInk, fontFamily: font.semibold, fontSize: 14 }}>Done</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View>
        {label("What was it for?")}
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
          {(Object.keys(CATEGORY_META) as Category[]).map((k) => {
            const on = k === category;
            const Icon = CATEGORY_META[k].icon;
            return (
              <Pressable key={k} onPress={() => pickCategory(k)} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`cat-${k}`}
                style={{ width: "23.5%", alignItems: "center", gap: 4, paddingVertical: 10, borderRadius: 16, borderWidth: 1,
                  borderColor: on ? c.cta : c.line, backgroundColor: on ? c.cta : c.card }}>
                <Icon size={22} color={on ? c.ctaInk : c.ink} />
                <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: 12 }}>{CATEGORY_META[k].label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput value={description} onChangeText={setDescription} maxLength={LIMITS.costDescription} placeholder="Note (optional), e.g. Lunch at the canteen"
          placeholderTextColor={c.muted + "b3"} accessibilityLabel="Note" testID="note"
          style={{ marginTop: 8, minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, fontFamily: font.medium, color: c.ink }} />
      </View>

      <View>
        {label("Who paid for it?")}
        <Pressable onPress={() => setPickPayer((v) => !v)} accessibilityRole="button" accessibilityLabel={`Who paid: ${payer?.name ?? "choose"}`} testID="paid-by"
          style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={{ flex: 1, color: c.ink, fontFamily: font.medium, fontSize: 16 }}>{payer?.name ?? "Choose who paid"}</Text>
          <ChevronDownIcon size={18} color={c.muted} />
        </Pressable>
        {pickPayer && (
          <View style={{ marginTop: 6, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
            {payers.map((p, i) => (
              <Pressable key={p.id} onPress={() => { setPaidBy(p.id); setPickPayer(false); }} accessibilityRole="button" accessibilityState={{ selected: p.id === paidBy }}
                style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: p.id === paidBy ? c.wash : "transparent" }}>
                <Text style={{ color: c.ink, fontFamily: p.id === paidBy ? font.semibold : font.medium, fontSize: 15 }}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Hint style={{ marginTop: 6 }}>They'll be credited this amount, so the team pays them back.</Hint>
      </View>

      <View>
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>{label("Split between")}<InfoTip id="split" label="splitting" /></View>
        <View style={{ flexDirection: "row", gap: 4, borderRadius: 16, backgroundColor: c.wash, padding: 4 }}>
          {SPLITS.map((s) => {
            const on = splitType === s.value;
            return (
              <Pressable key={s.value} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`split-${s.value}`}
                onPress={() => { setTabPicked(true); pickTab(s.value); }}
                style={[{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
                  on && { backgroundColor: c.card, shadowColor: "#101828", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 1 }]}>
                <Text style={{ color: on ? c.ink : c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Hint style={{ marginTop: 6 }} testID="split-summary">{summary}</Hint>
        {selfPaid ? <T style={{ marginTop: 6, color: c.owe, fontSize: 13 }} testID="self-paid">{selfPaid}</T> : null}
        {dropped ? <T style={{ marginTop: 4, color: c.goldInk, fontSize: 13 }}>Reduced and waived fees only work on Everyone, so they were removed.</T> : null}
      </View>

      <View style={{ borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
        {players.map((p, i) => {
          const included = splitType === "all" || selected.has(p.id);
          const a = adj[p.id] ?? { mode: "none" as Mode, fixed: "", reason: "" };
          const share = preview.shares?.get(p.id);
          const matchWaived = p.waivedForMatch && splitType === "all";
          const modes: { v: Mode; t: string }[] = [
            { v: "none", t: matchWaived ? "Waived (match fee)" : "Normal share" }, { v: "fixed", t: "Reduce fee" }, { v: "waived", t: "Waive" },
            ...(matchWaived ? [{ v: "charged" as Mode, t: "Charge anyway" }] : []),
          ];
          return (
            <View key={p.id} style={{ paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, opacity: included ? 1 : 0.55 }}>
              <Pressable onPress={() => splitType !== "all" && toggle(p.id)} disabled={splitType === "all"}
                accessibilityRole={splitType === "single" ? "radio" : splitType === "selected" ? "checkbox" : undefined}
                accessibilityState={{ checked: selected.has(p.id) }} accessibilityLabel={`Include ${p.name}`} testID={`sharer-${p.id}`}
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                {splitType !== "all" && (
                  <View style={{ width: 22, height: 22, borderRadius: splitType === "single" ? 11 : 5, borderWidth: 2, borderColor: selected.has(p.id) ? c.cta : c.line,
                    backgroundColor: selected.has(p.id) ? c.cta : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {selected.has(p.id) ? (splitType === "single"
                      ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.ctaInk }} />
                      : <CheckIcon size={14} strokeWidth={3} color={c.ctaInk} />) : null}
                  </View>
                )}
                <Avatar name={p.name} src={p.avatar} size={34} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: c.ink, fontFamily: font.medium, fontSize: 15 }}>{p.name}</Text>
                  {p.waivedForMatch && (
                    <Text style={{ color: c.goldInk, fontSize: 12 }}>{splitType !== "all" && included ? "Match fee waived | pays this cost" : "Match fee waived"}</Text>
                  )}
                </View>
                <Text style={{ width: 84, textAlign: "right", color: share === 0 ? c.muted : c.ink, fontFamily: font.bold, fontSize: 18 }}>
                  {included && share !== undefined ? formatRupees(share) : included ? "–" : ""}
                </Text>
              </Pressable>
              {included && showsOptions(p.id) && (
                <View style={{ marginTop: 8, paddingLeft: splitType !== "all" ? 80 : 46, gap: 8 }}>
                  <View style={{ alignSelf: "flex-start" }}>
                    <Pressable onPress={() => setOpenMode(openMode === p.id ? null : p.id)} accessibilityRole="button" accessibilityLabel={`Fee for ${p.name}: ${modes.find((m) => m.v === a.mode)?.t}`}
                      style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                      <Text style={{ color: c.ink, fontFamily: font.medium, fontSize: 13.5 }}>{modes.find((m) => m.v === a.mode)?.t}</Text>
                      <ChevronDownIcon size={14} color={c.ink} />
                    </Pressable>
                    {openMode === p.id && (
                      <View style={{ marginTop: 4, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
                        {modes.map((m, mi) => (
                          <Pressable key={m.v} onPress={() => { setPlayer(p.id, { mode: m.v }); setOpenMode(null); }} accessibilityRole="button" accessibilityState={{ selected: a.mode === m.v }}
                            style={{ paddingHorizontal: 12, paddingVertical: 9, borderTopWidth: mi ? 1 : 0, borderTopColor: c.line, backgroundColor: a.mode === m.v ? c.wash : "transparent" }}>
                            <Text style={{ color: c.ink, fontFamily: a.mode === m.v ? font.semibold : font.medium, fontSize: 13.5 }}>{m.t}</Text>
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
                        style={{ width: 80, borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6, color: c.ink, fontFamily: font.medium }} />
                    </View>
                  )}
                  {(a.mode === "fixed" || a.mode === "waived") && (
                    <ReasonPicker picks={WAIVE_PICKS} value={a.reason} label={`Reason for ${p.name}`} onChange={(reason) => setPlayer(p.id, { reason })} />
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>

      <ErrorText>{preview.problem ?? (error !== selfPaid ? error : null)}</ErrorText>
      <Button title={initial.expenseId ? "Save changes" : `Add ${amountPaise > 0 ? formatRupees(amountPaise) : "cost"}`} busyTitle="Saving…" busy={saving}
        onPress={save} testID="save-cost" />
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
