import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { LIMITS } from "@shared/text-rules";
import { WAIVE_PICKS, waiverReasonProblem } from "@shared/waiver-reasons";
import { padPress, perHead } from "@shared/match-view";
import { allocate, formatRupees, parseRupees, SplitError, type Adjustment } from "@shared/money/split";
import { saveExpense, type ExpenseInput } from "@/lib/actions";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { BackspaceIcon, CATEGORY_META, CheckIcon, ChevronDownIcon, type Category } from "./icons";
import { Avatar, Button, ErrorText, Hint, LabelMono, ObsCard } from "./pavilion";
import { InfoTip } from "./InfoTip";
import { ReasonPicker } from "./ReasonPicker";

type Mode = "none" | "fixed" | "waived" | "charged";
type SplitType = "all" | "selected" | "single";

export interface EditorPlayer { id: string; name: string; avatar?: string | null; waivedForMatch: boolean }
export interface EditorInitial {
  expenseId: string | null; amount: string; category: Category; description: string; paidBy: string; splitType: SplitType;
  selected: string[]; adjustments: Record<string, { mode: Mode; fixed: string; reason: string }>;
}

const SPLITS: { value: SplitType; label: string; hint: string }[] = [
  { value: "all", label: "Everyone", hint: "Ground, balls, umpire" },
  { value: "selected", label: "Some players", hint: "Food, drinks" },
  { value: "single", label: "One player", hint: "Someone's extra" },
];

/** Add or change a cost (src/app/matches/[id]/expenses/ExpenseEditor.tsx): the same split rules as the database. */
export function CostEditor({ matchId, roundingTo, players, initial, onSaved }: {
  matchId: string; roundingTo: string | null; players: EditorPlayer[]; initial: EditorInitial; onSaved: () => Promise<unknown>;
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

  const amountPaise = parseRupees(amount) ?? 0;
  const sharerIds = splitType === "all" ? players.map((p) => p.id) : players.filter((p) => selected.has(p.id)).map((p) => p.id);
  const byId = new Map(players.map((p) => [p.id, p]));

  // Same rules as the database: a match waiver applies unless this cost charges the player anyway, and never to a one-player extra.
  const preview = (() => {
    const effective = (id: string): Adjustment | undefined => {
      const a = adj[id];
      const mode = a?.mode ?? "none";
      if (mode === "fixed") return { type: "fixed", amountPaise: parseRupees(a.fixed || "0") ?? 0 };
      if (mode === "waived") return { type: "waived" };
      if (mode === "none" && byId.get(id)?.waivedForMatch && splitType === "all") return { type: "waived" };
      return undefined;
    };
    if (amountPaise <= 0 || sharerIds.length === 0) return { shares: null as Map<string, number> | null, problem: null as string | null };
    try {
      const out = allocate(amountPaise, sharerIds.map((id) => ({ playerId: id, adjustment: effective(id) })), [roundingTo, paidBy]);
      return { shares: new Map(out.map((s) => [s.playerId, s.amountPaise])), problem: null };
    } catch (e) {
      return { shares: null, problem: e instanceof SplitError ? e.message : "Check the amounts." };
    }
  })();
  const each = perHead(preview.shares);

  function toggle(id: string) {
    if (splitType === "single") return setSelected(new Set([id]));
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }
  const setPlayer = (id: string, patch: Partial<{ mode: Mode; fixed: string; reason: string }>) =>
    setAdj((prev) => ({ ...prev, [id]: { mode: prev[id]?.mode ?? "none", fixed: prev[id]?.fixed ?? "", reason: prev[id]?.reason ?? "", ...patch } }));

  async function save() {
    setError(null);
    if (amountPaise <= 0) return setError("Enter the amount, like 1200.");
    if (splitType !== "all" && sharerIds.length === 0) return setError("Pick who this cost is for.");
    if (preview.problem) return setError(preview.problem);
    // One player paying for himself: nothing to split (owner, 10 Dec 2026; the database refuses it too).
    if (splitType === "single" && sharerIds.length === 1 && sharerIds[0] === paidBy)
      return setError(`${byId.get(paidBy)?.name ?? "This player"} paid for it himself, so there's nothing to split. No need to add it.`);
    // Waive and Reduce fee need a real reason (the database checks too).
    for (const id of sharerIds) {
      const a = adj[id];
      if (a?.mode !== "fixed" && a?.mode !== "waived") continue;
      const problem = waiverReasonProblem(a.reason);
      if (problem) return setError(`${byId.get(id)?.name ?? "A player"}: ${problem}`);
    }
    const sharers: ExpenseInput["sharers"] = sharerIds
      .map((id) => {
        const a = adj[id];
        const mode = a?.mode ?? "none";
        return { player_id: id, adjustment: mode, fixed_paise: mode === "fixed" ? parseRupees(a.fixed || "0") : null, reason: mode === "none" ? "" : a?.reason ?? "" };
      })
      .filter((s) => splitType !== "all" || s.adjustment !== "none");
    setSaving(true);
    const r = await saveExpense({ expenseId: initial.expenseId, matchId, amount, category, description, paidBy, splitType, sharers });
    if (r.error) {
      setSaving(false);
      return setError(r.error);
    }
    await onSaved();
    router.back();
  }

  const label = (t: string) => <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize", marginBottom: 8 }}>{t}</Text>;
  const payer = byId.get(paidBy);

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
              <Pressable key={k} onPress={() => setCategory(k)} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`cat-${k}`}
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
            {players.map((p, i) => (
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
                onPress={() => { setSplitType(s.value); if (s.value === "single" && selected.size !== 1) setSelected(new Set(selected.size ? [[...selected][0]] : [])); }}
                style={[{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
                  on && { backgroundColor: c.card, shadowColor: "#101828", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 1 }]}>
                <Text style={{ color: on ? c.ink : c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Hint style={{ marginTop: 6 }}>{SPLITS.find((s) => s.value === splitType)?.hint}</Hint>
      </View>

      <View style={{ borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: "hidden" }}>
        {players.map((p, i) => {
          const included = splitType === "all" || selected.has(p.id);
          const a = adj[p.id] ?? { mode: "none" as Mode, fixed: "", reason: "" };
          const share = preview.shares?.get(p.id);
          const matchWaived = p.waivedForMatch && splitType === "all";
          const modes: { v: Mode; t: string }[] = [
            { v: "none", t: matchWaived ? "Waived (match)" : "Normal share" }, { v: "fixed", t: "Reduce fee" }, { v: "waived", t: "Waive" },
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
                  {p.waivedForMatch && <Text style={{ color: c.goldInk, fontSize: 12 }}>Waived for this match</Text>}
                </View>
                <Text style={{ width: 84, textAlign: "right", color: share === 0 ? c.muted : c.ink, fontFamily: font.bold, fontSize: 18 }}>
                  {included && share !== undefined ? formatRupees(share) : included ? "–" : ""}
                </Text>
              </Pressable>
              {included && (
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
                      <Text style={{ color: c.ink, fontSize: 14 }}>₹</Text>
                      <TextInput value={a.fixed} onChangeText={(t) => setPlayer(p.id, { fixed: t.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" placeholder="300"
                        placeholderTextColor={c.muted} accessibilityLabel={`Reduced fee for ${p.name}`}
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

      <ErrorText>{preview.problem ?? error}</ErrorText>
      <Button title={initial.expenseId ? "Save changes" : `Add ${amountPaise > 0 ? formatRupees(amountPaise) : "cost"}`} busyTitle="Saving…" busy={saving}
        onPress={save} testID="save-cost" />
    </View>
  );
}

/** The editor's starting values (src/app/matches/[id]/expenses/load.ts). Null when the cost isn't on this match. */
export function editorFor(d: {
  myId: string | null; team: { captain_id: string }; roster: { player_id: string; full_name: string; avatar_url: string | null }[];
  participants: { player_id: string; waived: boolean }[];
  expenses: { id: string; amount_paise: number; category: string; description: string | null; paid_by: string; split_type: SplitType }[];
  shares: { expense_id: string; player_id: string; adjustment: string; fixed_paise?: number | null; adjustment_reason?: string | null }[];
}, expenseId: string | null) {
  const byId = new Map(d.roster.map((r) => [r.player_id, r]));
  const players: EditorPlayer[] = d.participants
    .map((p) => ({ id: p.player_id, name: byId.get(p.player_id)?.full_name ?? "Former player", avatar: byId.get(p.player_id)?.avatar_url, waivedForMatch: p.waived }))
    .sort((a, b) => a.name.localeCompare(b.name));
  let initial: EditorInitial = {
    expenseId: null, amount: "", category: d.expenses.length === 0 ? "ground" : "food", description: "",
    paidBy: d.myId ?? d.team.captain_id, splitType: d.expenses.length === 0 ? "all" : "selected",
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
  return { players, initial, roundingTo: d.team.captain_id };
}
