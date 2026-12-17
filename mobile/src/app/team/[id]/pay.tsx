import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import Svg, { Defs, Stop, Circle as SvgCircle, LinearGradient as SvgGradient } from "react-native-svg";
import { shortDateTime } from "@shared/format";
import { formatRupees, parseRupees } from "@shared/money/split";
import { paidForLabel, paidWhen, paymentStatus } from "@shared/payments";
import { TakeBack } from "@/components/TakeBack";
import { waLink } from "@shared/share";
import { cleanUtr, isValidUtr, matchesCovered, PAY_OPTIONS, payNote, paymentMethodLabel } from "@shared/upi";
import { HeaderBell } from "@/components/HeaderBell";
import { PayBackList } from "@/components/PayBackList";
import { PayByQr } from "@/components/PayByQr";
import { ReportLink } from "@/components/ReportLink";
import { AlertIcon, CheckIcon, ClockIcon, LockIcon, WhatsAppIcon } from "@/components/icons";
import {
  Avatar, Body, Button, Card, Chip, EmptyState, ErrorText, HeroAmount, HeroHeader, Hint, LabelMono, ListCard, Loading, Note, ObsCard, PavilionScreen,
  SectionTitle, SlideSubmit, T, useCountUp, type InputRef,
} from "@/components/pavilion";
import { claimPayment } from "@/lib/actions";
import { MyProof, ProofPicker } from "@/components/Proof";
import type { PickedProof } from "@/lib/proof";
import { PROOF_TEXT } from "@shared/proof";
import { loadPay, type PayData } from "@/lib/data";
import { keys, refreshTeam } from "@/lib/query";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";

/** Pay your dues (src/app/teams/[id]/pay/page.tsx): pay by scanning the QR, then submit it for review. */
export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.pay(id), queryFn: () => loadPay(id) });
  useScreenTiming("/app/team/[id]/pay", !!q.data);
  const [sent, setSent] = useState(false);
  if (q.data === null) {
    return (
      <PavilionScreen tabBar="none">
        <HeroHeader back title="Pay" tall={false} />
        <Body><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={2} />;
  return <Pay d={q.data} sent={sent} onSent={() => setSent(true)} refetch={() => q.refetch()} />;
}

function Pay({ d, sent, onSent, refetch }: { d: PayData; sent: boolean; onSent: () => void; refetch: () => Promise<unknown> }) {
  const c = useColors();
  const { team, iCollect, pos, payee } = d;
  const first = payee.name.split(" ")[0];
  const shown = useCountUp(iCollect ? pos.holding : pos.toPay);
  const lastClaim = sent ? d.mine.find((p) => p.status === "claimed" && p.direction === "in") : undefined;

  return (
    <PavilionScreen testID="pay-screen" onRefresh={refetch} tabBar="teams">
      <HeroHeader back eyebrow={team.name} title={iCollect ? "Team money" : "Pay your dues"} bell={<HeaderBell />} />
      <Body>
        <ObsCard testID="pay-card">
          <LabelMono color={obs.muted}>{iCollect ? "Team money you're holding" : pos.toPay > 0 ? "Left to pay" : "Nothing left to pay"}</LabelMono>
          <View style={{ marginTop: 10 }}>
            <HeroAmount paise={shown} size={48} color={!iCollect && pos.toPay === 0 ? obs.pitch : obs.ink} testID="pay-amount" />
          </View>
          {!iCollect && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
              <Avatar name={payee.name} src={payee.avatar} size={38} />
              <View style={{ flex: 1 }}>
                <T numberOfLines={1} style={{ color: obs.ink, fontFamily: font.semibold }}>{payee.name}</T>
                <T style={{ color: obs.muted, fontSize: 13 }}>{payee.role}</T>
              </View>
            </View>
          )}
          {iCollect && (
            <T style={{ color: obs.muted, fontSize: 14, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
              You collect this team's payments, so there's nothing for you to pay. Your own share comes out of what you collect.
            </T>
          )}
          {pos.pending > 0 && !sent && (
            <View style={{ marginTop: 12, flexDirection: "row", gap: 8, backgroundColor: obs.goldSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 }}>
              <ClockIcon size={16} color={obs.goldInk} />
              <T style={{ flex: 1, color: obs.goldInk, fontSize: 14 }}>
                {`${formatRupees(pos.pending)} you've paid is In Review. Your payment time is locked; ${first} will approve it.`}
              </T>
            </View>
          )}
          {pos.teamOwesMe > 0 && (
            <T style={{ color: obs.muted, fontSize: 14, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
              The team owes you {formatRupees(pos.teamOwesMe)}. {first} will pay you back.
            </T>
          )}
        </ObsCard>

        {sent && <Receipt d={d} lastClaim={lastClaim} />}

        {pos.passOn > 0 && (
          <>
            <SectionTitle>Team money you're holding</SectionTitle>
            <Card style={{ padding: 16, gap: 8 }}>
              <T style={{ fontFamily: font.semibold, fontSize: 28 }}>{formatRupees(pos.passOn)}</T>
              <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
                You collected this for the team. Pay back players the team owes from it, then hand the rest to {first}, who collects for the team now.
                {pos.passOn < pos.heldByMe ? ` You keep the other ${formatRupees(pos.heldByMe - pos.passOn)}: the team owes you that.` : ""}
              </T>
              {payee.upiForLink && (
                <>
                  {payee.upiChangedAt && <UpiChanged name={payee.name} role={payee.role} at={payee.upiChangedAt} />}
                  <PayByQr compactLabel={`Hand ${formatRupees(pos.passOn)} to ${first} by UPI`} payTo={first}
                    payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: pos.passOn, note: `CricSplit ${team.name} team money` }} />
                </>
              )}
              <T style={{ color: c.muted, fontSize: 12 }}>{first} records it as received on their Payments screen.</T>
            </Card>
            {d.owed.length > 0 && (
              <>
                <Hint style={{ marginTop: 16, marginBottom: 8 }}>Players the team owes:</Hint>
                <PayBackList teamId={team.id} teamName={team.name} owed={d.owed} upi={d.owedUpi} holdingHint holdingPaise={pos.heldByMe} />
              </>
            )}
          </>
        )}

        {pos.toPay > 0 && !iCollect && !sent && <View style={{ marginTop: 20 }}><PayPanel d={d} onSent={onSent} /></View>}

        {d.mine.length > 0 && (
          <>
            <SectionTitle>Your payments</SectionTitle>
            <ListCard label="Your payments">
              {d.mine.map((p, i) => {
                const st = paymentStatus(p);
                return (
                  <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontFamily: font.semibold }}>{p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}</T>
                      <T style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>
                        {paidWhen(p.paid_at)}{p.utr ? `, UTR ${p.utr}` : ""}{p.pay_ref ? `, ref ${p.pay_ref}` : ""}{p.status === "rejected" && p.rejected_reason ? `. ${p.rejected_reason}` : ""}
                      </T>
                      {paidForLabel(p, d.paidFor.get(p.id)) ? (
                        <T testID="paid-for" style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{paidForLabel(p, d.paidFor.get(p.id))}</T>
                      ) : null}
                      <MyProof p={p} teamId={team.id} onChanged={() => void refreshTeam(team.id, keys.pay(team.id))} />
                      {p.status === "claimed" && p.claimed_by_player && p.direction === "in" && (
                        <TakeBack paymentId={p.id} amountPaise={p.amount_paise} onDone={() => refreshTeam(team.id, keys.pay(team.id))} />
                      )}
                      {p.direction === "in" && p.method !== "write_off" && <ReportLink payment={p.id} />}
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <T style={{ fontFamily: font.semibold, fontSize: 17 }}>{formatRupees(p.amount_paise)}</T>
                      <Chip tone={st.tone}>{st.label}</Chip>
                    </View>
                  </View>
                );
              })}
            </ListCard>
          </>
        )}
      </Body>
    </PavilionScreen>
  );
}

/** Shown for 48 hours after the collector's UPI ID changed (UpiChangedWarning.tsx). */
function UpiChanged({ name, role, at }: { name: string; role: string; at: string }) {
  const c = useColors();
  return (
    <View accessibilityRole="alert" style={{ marginTop: 12, flexDirection: "row", gap: 8, borderRadius: 16, backgroundColor: c.ballSoft, paddingHorizontal: 14, paddingVertical: 10 }}>
      <AlertIcon size={18} color={c.owe} />
      <T style={{ flex: 1, color: c.owe, fontSize: 14, lineHeight: 20 }}>
        <T style={{ color: c.owe, fontFamily: font.semibold, fontSize: 14 }}>UPI ID changed recently</T> ({shortDateTime(at)}). Check with {name.split(" ")[0]}, your{" "}
        {role.toLowerCase()}, before paying: call or message them, not through a link someone sent you.
      </T>
    </View>
  );
}

/** Step 1, pay by UPI; step 2, say you've paid (PayPanel.tsx). */
function PayPanel({ d, onSent }: { d: PayData; onSent: () => void }) {
  const c = useColors();
  const { team, payee, pos, payRef, openMatches } = d;
  const first = payee.name.split(" ")[0];
  const full = String(pos.toPay / 100);
  const [amount, setAmount] = useState(full);
  const [how, setHow] = useState("");
  const [utr, setUtr] = useState("");
  // Section T: the screenshot is the main proof for UPI; the UTR is the fallback (either, or both).
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUtr, setShowUtr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<InputRef>(null);
  const paise = parseRupees(amount) ?? 0;
  const cash = how === "cash";
  // UPI needs a screenshot or the 12-digit UTR; a UTR, when given, must be the 12 digits.
  const utrOk = utr === "" || isValidUtr(utr);
  const proven = proof !== null || (utr !== "" && isValidUtr(utr));
  const ready = paise > 0 && how !== "" && !uploading && (cash || (utrOk && proven));

  async function submit() {
    setBusy(true);
    setError(null);
    const r = await claimPayment({ teamId: team.id, amount, how, utr, proof: cash ? null : proof?.path ?? null });
    if (r.error) {
      setBusy(false);
      return setError(r.error);
    }
    // Show the receipt now; the balances refresh behind it.
    setBusy(false);
    onSent();
    void refreshTeam(team.id, "none");
  }

  return (
    <View style={{ gap: 20 }}>
      <Card style={{ padding: 20 }}>
        <LabelMono><Text style={{ color: c.ink }}>1</Text> · Pay {payee.name}</LabelMono>
        <View accessibilityLabel="How much" style={{ flexDirection: "row", gap: 4, marginTop: 12, borderRadius: 16, backgroundColor: c.wash, padding: 4 }}>
          {[{ id: "full", label: `Full ${formatRupees(pos.toPay)}`, on: amount === full }, { id: "part", label: "Part of it", on: amount !== full }].map((o) => (
            <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: o.on }} testID={`amount-${o.id}`}
              onPress={() => { if (o.id === "full") setAmount(full); else { setAmount(""); box.current?.focus(); } }}
              style={[{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
                o.on && { backgroundColor: c.card, shadowColor: "#0b0f14", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 }]}>
              <T style={{ color: o.on ? c.ink : c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{o.label}</T>
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.wash + "99", paddingHorizontal: 16, paddingVertical: 6 }}>
          <Text style={{ color: c.muted, fontFamily: font.light, fontSize: 24 }}>₹</Text>
          <TextInput ref={box} value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.,]/g, ""))} keyboardType="decimal-pad" accessibilityLabel="Amount to pay"
            testID="pay-amount-input" style={{ flex: 1, minWidth: 0, color: c.ink, fontFamily: font.light, fontSize: 40, letterSpacing: -1, paddingVertical: 2 }} />
          <LabelMono color={c.faint}>{paise === pos.toPay ? "Full" : "Part"}</LabelMono>
        </View>
        {paise > 0 && paise < pos.toPay && <T style={{ color: c.muted, fontSize: 14, marginTop: 8 }}>You'll still owe {formatRupees(pos.toPay - paise)} after this.</T>}

        {payee.upiForLink ? (
          <>
            <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: c.wash, paddingHorizontal: 14, paddingVertical: 10 }}>
              <LockIcon size={18} color={c.muted} />
              <View style={{ flex: 1 }}>
                <T style={{ color: c.muted, fontSize: 12 }}>{payee.role}'s UPI ID</T>
                <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{payee.upiMasked}</T>
              </View>
              {payRef && (
                <View style={{ alignItems: "flex-end" }} testID="pay-ref">
                  <T style={{ color: c.muted, fontSize: 12 }}>Reference</T>
                  <LabelMono color={c.ink} style={{ fontSize: 13, textTransform: "none" }}>{payRef}</LabelMono>
                </View>
              )}
            </View>
            {payee.upiChangedAt && <UpiChanged name={payee.name} role={payee.role} at={payee.upiChangedAt} />}
            <PayByQr payTo={first}
              payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: paise, payRef,
                note: payNote({ payRef, team: team.name, matches: matchesCovered(openMatches, paise) }) }} />
            <Hint style={{ marginTop: 8 }}>
              {`The QR code fills in the amount${payRef ? `, and ${payRef} in the payment note so ${first} can find it` : ""}. Copying the UPI ID puts it straight into your clipboard without showing it.`}
            </Hint>
          </>
        ) : (
          <View style={{ marginTop: 16 }}>
            <Note>{`${payee.name} hasn't added a UPI ID yet. Pay them in cash or ask for their UPI ID; they record cash payments themselves.`}</Note>
          </View>
        )}
      </Card>

      <Card style={{ padding: 20, gap: 16 }}>
        <LabelMono><Text style={{ color: c.ink }}>2</Text> · Tell {first} you've paid</LabelMono>
        <View>
          <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize", marginBottom: 8 }}>How did you pay?</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="How did you pay?" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {PAY_OPTIONS.map((o) => {
              const on = how === o.value;
              return (
                <Pressable key={o.value} onPress={() => setHow(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`how-${o.value}`}
                  style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: on ? c.cta : c.line,
                    backgroundColor: on ? c.cta : c.card, justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}>
                  <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {how !== "" && !cash && (
          <View style={{ gap: 12 }}>
            <ProofPicker teamId={team.id} value={proof} onUploading={setUploading} hint={PROOF_TEXT.hint}
              onChange={(p, removed) => { setProof(p); if (removed) setShowUtr(true); }} />
            {showUtr || utr !== "" ? (
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>{`UPI reference (UTR)${proof ? ", optional" : ""}`}</Text>
                  <InfoTip id="utr" label="the UTR" />
                </View>
                <TextInput value={utr} onChangeText={(t) => setUtr(cleanUtr(t))} keyboardType="number-pad" placeholder="12-digit number" placeholderTextColor={c.muted + "b3"}
                  accessibilityLabel={`UPI reference (UTR)${proof ? ", optional" : ""}`} testID="utr"
                  style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, letterSpacing: 1.5, fontFamily: font.medium, color: c.ink }} />
                <Hint>{utr.length > 0 && utr.length < 12 ? `${utr.length} of 12 digits` : "It's in the payment's details in your UPI app."}</Hint>
              </View>
            ) : (
              <Pressable onPress={() => setShowUtr(true)} accessibilityRole="button" hitSlop={8} testID="utr-instead" style={{ minHeight: 32, justifyContent: "center" }}>
                <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>{PROOF_TEXT.utrInstead}</T>
              </Pressable>
            )}
            {!proven && !uploading ? <Hint testID="proof-needed">{PROOF_TEXT.needOne}</Hint> : null}
          </View>
        )}
        {cash && <Hint>{first} will approve it once they have the cash.</Hint>}
        <ErrorText>{error}</ErrorText>
        <SlideSubmit title={`Submit ${paise > 0 ? formatRupees(paise) : ""} for review`} busyTitle="Sending…" busy={busy} disabled={!ready} onSubmit={() => void submit()} testID="submit-payment" />
        <Hint style={{ textAlign: "center" }}>
          Your payment time is locked the moment you submit. It shows In Review until {first} approves it, and your Form uses the time you paid.
        </Hint>
      </Card>
    </View>
  );
}

/** "Sent for review" with a receipt stub. */
function Receipt({ d, lastClaim }: { d: PayData; lastClaim?: PayData["mine"][number] }) {
  const c = useColors();
  const first = d.payee.name.split(" ")[0];
  return (
    <View accessibilityRole="summary" testID="receipt" style={{ marginTop: 20 }}>
      <View style={{ alignItems: "center" }}>
        <View style={{ width: 72, height: 72 }}>
          <Svg width={72} height={72} style={{ position: "absolute" }}>
            <Defs>
              <SvgGradient id="ring" x1="0" y1="0" x2="1" y2="1">
                {["#ff8fb8", "#ffc978", "#7febc4", "#8faeff", "#c79bff"].map((s, i) => <Stop key={s} offset={i / 4} stopColor={s} />)}
              </SvgGradient>
            </Defs>
            <SvgCircle cx={36} cy={36} r={36} fill="url(#ring)" />
          </Svg>
          <View style={{ position: "absolute", left: 3, top: 3, width: 66, height: 66, borderRadius: 33, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
            <CheckIcon size={30} strokeWidth={2.4} color={c.ctaInk} />
          </View>
        </View>
        <T accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 24, marginTop: 12 }}>Sent for review</T>
        <T style={{ color: c.muted, fontSize: 14, textAlign: "center", maxWidth: 300, marginTop: 6 }}>
          Submitted. It's In Review until {first} approves it, and your time is locked.
        </T>
      </View>
      {lastClaim && (
        <Card style={{ marginTop: 16 }}>
          <View style={{ alignItems: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 }}>
            <LabelMono>Amount</LabelMono>
            <View style={{ marginTop: 8 }}><HeroAmount paise={lastClaim.amount_paise} size={38} /></View>
            <View style={{ marginTop: 8 }}><Chip tone="gold">In Review</Chip></View>
          </View>
          <View style={{ marginHorizontal: 20, borderTopWidth: 2, borderStyle: "dashed", borderTopColor: c.line }} />
          <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
            {[["To", d.payee.name], ["Team", d.team.name], ["How", paymentMethodLabel(lastClaim)], ...(lastClaim.utr ? [["UTR", lastClaim.utr]] : []),
              ...(lastClaim.pay_ref ? [["Reference", lastClaim.pay_ref]] : []),
              ["Time locked", shortDateTime(lastClaim.paid_at)]].map(([k, v]) => (
              <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6 }}>
                <T style={{ color: c.muted, fontSize: 14 }}>{k}</T>
                {k === "UTR" || k === "Reference" || k === "Time locked" ? <LabelMono color={c.ink} style={{ fontSize: 12 }}>{v}</LabelMono>
                  : <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 14 }}>{v}</T>}
              </View>
            ))}
          </View>
        </Card>
      )}
      <View style={{ marginTop: 16, gap: 8 }}>
        <Button variant="whatsapp" title="Let them know" icon={<WhatsAppIcon size={18} color="#fff" />} testID="let-them-know"
          onPress={() => Linking.openURL(waLink(`Hi ${first}, I've paid my cricket dues for ${d.team.name}. It's In Review on CricSplit, please approve it.`))} />
        <Button variant="ghost" title="Done" onPress={() => router.navigate("/home")} />
      </View>
    </View>
  );
}
