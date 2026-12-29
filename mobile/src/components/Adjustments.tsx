import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { formatRupees, parseRupees } from "@shared/money/split";
import * as A from "@/lib/actions";
import type { MatchAdjustment } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CATEGORY_META, CheckIcon, type Category } from "./icons";
import { Card, Chip, ErrorText, ListCard, Select, SmallButton, T } from "./pavilion";

type Result = A.Result;
const day = (s: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(s));
const dayTime = (s: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(s));

/** Extra costs and refunds on an archived match, with what each person can do about them (Adjustments.tsx). */
export function AdjustmentList({ items, myName, captain, admin, after }: { items: MatchAdjustment[]; myName: string | null; captain: boolean; admin: boolean; after: () => Promise<unknown> }) {
  const [now] = useState(() => Date.now());
  return (
    <ListCard label="Adjustments">
      {items.map((a, i) => <Item key={a.id} a={a} myName={myName} first={i === 0} captain={captain} admin={admin} after={after} now={now} />)}
    </ListCard>
  );
}

function Item({ a, myName, first, captain, admin, after, now }: { a: MatchAdjustment; myName: string | null; first: boolean; captain: boolean; admin: boolean; after: () => Promise<unknown>; now: number }) {
  const c = useColors();
  const [showShares, setShowShares] = useState(false);
  const gone = a.status === "cancelled" || a.status === "corrected";
  const waiting = a.status === "pending" && new Date(a.counts_from).getTime() > now;
  const sign = a.kind === "extra" ? "+" : "−";
  const what = a.corrects ? "Correction" : a.kind === "extra" ? "Extra cost" : "Refund";
  const myOpenQuestion = a.questions.find((q) => q.mine && !q.withdrawn);
  // Questions can be answered or withdrawn only while it hasn't counted or been closed.
  const live = a.status === "pending" || a.status === "questioned";
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }} testID={`adj-${a.id}`}>
      <View style={{ width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: a.kind === "extra" ? c.ballSoft : c.turf }}>
        <Text style={{ color: a.kind === "extra" ? c.owe : c.pitch, fontFamily: font.semibold, fontSize: 18 }}>{sign}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T style={{ fontFamily: font.semibold, color: gone ? c.muted : c.ink, textDecorationLine: gone ? "line-through" : "none" }}>{a.reason}</T>
        <T style={{ color: c.muted, fontSize: 14 }}>
          {what} {formatRupees(a.amount_paise)}, shared by {a.players}. {a.kind === "extra" ? "Paid by" : "Received by"} {a.paid_by_name === myName ? "you" : a.paid_by_name}. Added {day(a.created_at)}.
        </T>
        {a.my_part !== null && !gone && <T style={{ fontFamily: font.semibold, fontSize: 14 }}>Your part: {sign}{formatRupees(a.my_part)}</T>}
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {a.status === "pending" && <Chip tone="gold">{waiting ? `Pending, counts from ${dayTime(a.counts_from)}` : "Counting now"}</Chip>}
          {a.status === "questioned" && <Chip tone="red">Questioned, paused</Chip>}
          {a.status === "cancelled" && <Chip>Cancelled</Chip>}
          {a.status === "corrected" && <Chip>Taken back</Chip>}
        </View>
        {gone && a.closed_note ? <T style={{ color: c.muted, fontSize: 14 }}>{a.closed_note}</T> : null}

        {a.shares && !gone && (
          <View>
            <Pressable onPress={() => setShowShares((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showShares }} hitSlop={6}>
              <Text style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14 }}>{showShares ? "▾" : "▸"} Who shares it</Text>
            </Pressable>
            {showShares && a.shares.map((s) => (
              <View key={s.name} style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}>
                <T style={{ color: c.muted, fontSize: 14 }}>{s.name}</T>
                <T style={{ color: c.muted, fontSize: 14 }}>{sign}{formatRupees(s.amount_paise)}</T>
              </View>
            ))}
          </View>
        )}

        {a.questions.length > 0 && (
          <View style={{ marginTop: 4, gap: 8, borderLeftWidth: 2, borderLeftColor: c.line, paddingLeft: 12 }}>
            {a.questions.map((q) => (
              <View key={q.id} style={{ gap: 3 }}>
                <T style={{ fontSize: 14, color: q.withdrawn ? c.muted : c.ink }}>
                  <T style={{ fontFamily: font.semibold, fontSize: 14 }}>{q.mine ? "You" : q.asker}</T> asked: {q.reason}{q.withdrawn ? <T style={{ color: c.muted, fontSize: 14 }}> (withdrawn)</T> : null}
                </T>
                {q.answer ? <T style={{ color: c.muted, fontSize: 14 }}><T style={{ fontFamily: font.semibold, fontSize: 14 }}>Captain:</T> {q.answer}</T> : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  {live && captain && !q.withdrawn && !q.answer && (
                    <NoteAction label="Answer" prompt="Your answer (players see it)" submit="Send answer" done="Answer sent."
                      run={(note) => A.answerQuestion(q.id, note)} after={after} />
                  )}
                  {live && q.mine && !q.withdrawn && (
                    <NoteAction label="Withdraw my question" submit="Withdraw" done="Question withdrawn." noNote run={() => A.withdrawQuestion(q.id)} after={after} />
                  )}
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4, marginTop: 2 }}>
          {a.my_part !== null && !myOpenQuestion && (waiting || a.status === "questioned") && (
            <NoteAction label="Question this" prompt="What looks wrong? (your captain sees this)" placeholder="We never bought new kit" submit="Send question"
              done="Question sent. It's paused until it's sorted out." run={(note) => A.questionAdjustment(a.id, note)} after={after} testID="question-this" />
          )}
          {captain && (a.status === "pending" || a.status === "questioned") && (
            <NoteAction label="Cancel it" danger prompt="Why? (players see this)" submit="Cancel it" done="Cancelled. Players are told on WhatsApp."
              run={(note) => A.closeAdjustment(a.id, "cancel", note)} after={after} testID="cancel-adj" />
          )}
          {captain && a.status === "counted" && !a.corrects && (
            <NoteAction label="This was a mistake" danger prompt="What was wrong? (players see this)" placeholder="Typed ₹6,000 instead of ₹600" submit="Take it back"
              done="Taken back. Players are told on WhatsApp." run={(note) => A.closeAdjustment(a.id, "mistake", note)} after={after} />
          )}
          {admin && a.status === "questioned" && !waiting && (
            <NoteAction label="Settle this (admin)" prompt="Your note for the team" submit="Settle" done="Settled." after={after}
              choices={[{ label: "Count it", run: (note) => A.settleAdjustment(a.id, true, note) }, { label: "Cancel it", run: (note) => A.settleAdjustment(a.id, false, note) }]} />
          )}
        </View>
      </View>
    </View>
  );
}

/** A small link that opens a one-line note and a button (NoteAction.tsx). */
function NoteAction({ label, prompt, placeholder, submit, done, danger, noNote, run, choices, after, testID }: {
  label: string; prompt?: string; placeholder?: string; submit: string; done: string; danger?: boolean; noNote?: boolean;
  run?: (note: string) => Promise<Result>; choices?: { label: string; run: (note: string) => Promise<Result> }[]; after: () => Promise<unknown>; testID?: string;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go(fn: (note: string) => Promise<Result>) {
    if (!noNote && note.trim().length < 3) return setError("Write at least a few words.");
    setBusy(true);
    setError(null);
    const r = await fn(note);
    setBusy(false);
    if (r.error) return setError(r.error);
    setOpen(false);
    setNote("");
    Alert.alert(done);
    await after();
  }
  const link = (onPress: () => void) => (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" hitSlop={6} testID={testID}>
      <Text style={{ color: danger ? c.owe : c.pitch, fontFamily: font.semibold, fontSize: 14 }}>{busy ? "…" : label}</Text>
    </Pressable>
  );
  if (noNote && run) return <>{link(() => void go(run))}{error ? <T style={{ color: c.owe, fontSize: 12 }}>{error}</T> : null}</>;
  if (!open) return link(() => setOpen(true));
  return (
    <View style={{ width: "100%", marginTop: 8, gap: 8, borderRadius: 16, backgroundColor: c.wash, padding: 12 }}>
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12 }}>{prompt ?? label}</Text>
      <TextInput value={note} onChangeText={setNote} maxLength={300} placeholder={placeholder} placeholderTextColor={c.muted} autoFocus accessibilityLabel={prompt ?? label}
        testID="note-input" style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, fontFamily: font.medium, color: c.ink }} />
      {error ? <T style={{ color: c.owe, fontSize: 12 }}>{error}</T> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {choices ? choices.map((ch) => <SmallButton key={ch.label} title={ch.label} busy={busy} onPress={() => void go(ch.run)} />)
          : run ? <SmallButton primary={!danger} title={submit} busy={busy} onPress={() => void go(run)} testID="note-submit" /> : null}
        <Pressable onPress={() => setOpen(false)} hitSlop={8}><Text style={{ color: c.muted, fontSize: 14 }}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}

type Player = { player_id: string; name: string; waived: boolean };

/**
 * The captain adds an extra cost or a refund to an archived match (AdjustmentForm.tsx). An extra
 * cost bigger than the whole match cost first shows what each player would pay, to catch a typo.
 */
export function AdjustmentForm({ matchId, players, people, collectorId, originalTotal, after, onClose }: {
  matchId: string; players: Player[]; people: { player_id: string; name: string }[]; collectorId: string; originalTotal: number;
  after: () => Promise<unknown>; onClose: () => void;
}) {
  const c = useColors();
  const [kind, setKind] = useState<"extra" | "refund">("extra");
  const [who, setWho] = useState<"all" | "some">("all");
  const [picked, setPicked] = useState(() => new Set(players.filter((p) => !p.waived).map((p) => p.player_id)));
  const [amountText, setAmountText] = useState("");
  const [category, setCategory] = useState<Category>("balls");
  const [reason, setReason] = useState("");
  const [paidBy, setPaidBy] = useState(collectorId);
  const [check, setCheck] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paying = players.filter((p) => !p.waived).length;
  const sharers = who === "all" ? paying : picked.size;
  const amount = parseRupees(amountText) ?? 0;
  const big = kind === "extra" && amount > originalTotal;

  async function send(confirmBig: boolean) {
    // The typo check: a big extra cost is shown per player first.
    if (big && !confirmBig) {
      const each = sharers ? Math.round(amount / 100 / sharers) * 100 : amount;
      return setCheck(`Each of ${sharers} player${sharers === 1 ? "" : "s"} will pay about ${formatRupees(each)} more. That's more than the whole match cost (${formatRupees(originalTotal)}). Is this right?`);
    }
    setBusy(true);
    setError(null);
    const r = await A.addAdjustment({ matchId, kind, amount: amountText, category, reason, paidBy, players: who === "all" ? null : [...picked], confirmBig });
    setBusy(false);
    setCheck(null);
    if (r.error) return setError(r.error);
    Alert.alert(kind === "extra" ? "Extra cost added. Players are told on WhatsApp." : "Refund added. Players are told on WhatsApp.");
    onClose();
    await after();
  }

  const label = (t: string) => <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, marginBottom: 8 }}>{t}</Text>;
  const input = { minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, fontFamily: font.medium, color: c.ink } as const;
  const radio = (on: boolean) => (
    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? c.ink : c.line, alignItems: "center", justifyContent: "center" }}>
      {on ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.ink }} /> : null}
    </View>
  );

  return (
    <Card style={{ marginBottom: 12, padding: 16, gap: 16 }} testID="adjustment-form">
      <View>
        {label("What is it?")}
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 8 }}>
          {(["extra", "refund"] as const).map((k) => (
            <Pressable key={k} onPress={() => { setKind(k); setCheck(null); if (k === "refund") setCategory("ground"); }} accessibilityRole="radio" accessibilityState={{ checked: kind === k }}
              testID={`adj-${k}`} style={{ flex: 1, borderRadius: 16, borderWidth: 1, borderColor: kind === k ? c.pitch : c.line, backgroundColor: kind === k ? c.turf : c.card, padding: 10 }}>
              <Text style={{ color: kind === k ? c.pitch : c.ink, fontFamily: kind === k ? font.semibold : font.medium, fontSize: 14 }}>{k === "extra" ? "Extra cost" : "Refund"}</Text>
              <T style={{ color: c.muted, fontSize: 12 }}>{k === "extra" ? "Something you forgot to add" : "Money given back to the team"}</T>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          {label("Amount (₹)")}
          <TextInput value={amountText} onChangeText={(t) => { setAmountText(t.replace(/[^\d]/g, "")); setCheck(null); }} keyboardType="number-pad" placeholder="600"
            placeholderTextColor={c.muted + "b3"} accessibilityLabel="Amount (₹)" testID="adj-amount" style={input} />
        </View>
        <View style={{ flex: 1 }}>
          {label("For")}
          <Select label="For" value={category} onChange={setCategory} options={(Object.keys(CATEGORY_META) as Category[]).map((k) => ({ value: k, label: CATEGORY_META[k].label }))} />
        </View>
      </View>
      <View>
        {label("Reason (players see this)")}
        <TextInput value={reason} onChangeText={setReason} maxLength={200} placeholder={kind === "extra" ? "Balls, forgot to add" : "Ground refunded part of the fee"}
          placeholderTextColor={c.muted + "b3"} accessibilityLabel="Reason (players see this)" testID="adj-reason" style={input} />
      </View>
      <View>
        {label(kind === "extra" ? "Who paid for it?" : "Who received the money?")}
        <Select label={kind === "extra" ? "Who paid for it?" : "Who received the money?"} value={paidBy} onChange={setPaidBy}
          options={people.map((p) => ({ value: p.player_id, label: p.name }))} />
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {label("Who shares it?")}
        <Pressable onPress={() => setWho("all")} accessibilityRole="radio" accessibilityState={{ checked: who === "all" }} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {radio(who === "all")}<T style={{ flex: 1, fontSize: 14 }}>Everyone who played ({paying}). Waived players don't share it.</T>
        </Pressable>
        <Pressable onPress={() => setWho("some")} accessibilityRole="radio" accessibilityState={{ checked: who === "some" }} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {radio(who === "some")}<T style={{ fontSize: 14 }}>Only some players</T>
        </Pressable>
        {who === "some" && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 6 }}>
            {players.map((p) => {
              const on = picked.has(p.player_id);
              return (
                <Pressable key={p.player_id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  onPress={() => setPicked((s) => { const n = new Set(s); if (on) n.delete(p.player_id); else n.add(p.player_id); return n; })}
                  style={{ width: "49%", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, borderWidth: 1, borderColor: c.line, paddingHorizontal: 10, paddingVertical: 8 }}>
                  <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 2, borderColor: on ? c.cta : c.line, backgroundColor: on ? c.cta : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {on ? <CheckIcon size={12} strokeWidth={3} color={c.ctaInk} /> : null}
                  </View>
                  <T numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{p.name}</T>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
      {big && !check && (
        <View style={{ borderRadius: 16, backgroundColor: c.goldSoft, paddingHorizontal: 14, paddingVertical: 10 }}>
          <T style={{ color: c.goldInk, fontSize: 14 }}>That's more than the whole match cost, so players get 48 hours to question it before it counts.</T>
        </View>
      )}
      {check && (
        <View accessibilityRole="alert" style={{ borderRadius: 16, borderWidth: 1, borderColor: c.goldLine, backgroundColor: c.goldSoft, padding: 14, gap: 12 }}>
          <T style={{ color: c.goldInk, fontFamily: font.semibold, fontSize: 14 }}>{check}</T>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SmallButton primary title="Yes, add it" busy={busy} onPress={() => void send(true)} testID="adj-confirm" />
            <SmallButton title="Fix the amount" onPress={() => setCheck(null)} />
          </View>
        </View>
      )}
      <ErrorText>{error}</ErrorText>
      {!check && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <SmallButton primary title={kind === "extra" ? "Add extra cost" : "Add refund"} busy={busy} onPress={() => void send(false)} testID="adj-save" />
          <Pressable onPress={onClose} hitSlop={8}><Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Cancel</Text></Pressable>
        </View>
      )}
    </Card>
  );
}
