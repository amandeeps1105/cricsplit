import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { clockTime, shortDateTime } from "@shared/format";
import { formatRupees, parseRupees } from "@shared/money/split";
import { paidForLabel, paidWhen } from "@shared/payments";
import { waLink } from "@shared/share";
import { cleanUtr, isValidUtr, matchesCovered, PAY_OPTIONS, payNote, paymentMethodLabel } from "@shared/upi";
import { BackSky, BALL_PHOTO, GlassTabs, Ground, GroundHead, GroundSheet, PhotoAmount, PhotoLine, useU, PlainHead } from "@/components/ground";
import { PayBackList } from "@/components/PayBackList";
import { PayByQr } from "@/components/PayByQr";
import { PaymentRow } from "@/components/PaymentRow";
import { AlertIcon, CheckIcon, ClockIcon, ReviewIcon, WhatsAppIcon } from "@/components/icons";
import { tickSeen,
  Avatar, Body, Button, Card, EmptyState, ErrorText, Hint, Loading, Note, PavilionScreen, SectionTitle, SlideSubmit, SmallButton, T, type InputRef,
} from "@/components/pavilion";
import { claimPayment } from "@/lib/actions";
import { ProofPicker } from "@/components/Proof";
import type { PickedProof } from "@/lib/proof";
import { PROOF_TEXT } from "@shared/proof";
import { loadPay, type PayData } from "@/lib/data";
import { success, thunk, tick, warning } from "@/lib/haptics";
import { keys, queryClient, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";
import { Press } from "@/components/Press";

/** Pay your dues (src/app/teams/[id]/pay/page.tsx): pay by scanning the QR, then submit it for review. */
export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.pay(id), queryFn: () => loadPay(id) });
  useScreenTiming("/app/team/[id]/pay", !!q.data);
  const [sent, setSent] = useState(false);
  if (q.data === null) {
    return (
      <PavilionScreen tabBar="none">
        <PlainHead back backTo="/teams" title="Pay" />
        <Body><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={2} />;
  return <Pay d={q.data} sent={sent} onSent={() => setSent(true)} refetch={() => q.refetch()} />;
}

function Pay({ d, sent, onSent, refetch }: { d: PayData; sent: boolean; onSent: () => void; refetch: () => Promise<unknown> }) {
  const c = useColors();
  const u = useU();
  const { team, iCollect, pos, payee } = d;
  const first = payee.name.split(" ")[0];
  const lastClaim = sent ? d.mine.find((p) => p.status === "claimed" && p.direction === "in") : undefined;
  const paying = pos.toPay > 0 && !iCollect && !lastClaim;
  // Pay in two steps (owner, 23 Dec 2026): 1. scan the QR code, 2. tell the collector. Nothing is saved between them; the phone's Back
  // goes from step 2 to step 1.
  const [step, setStep] = useState<1 | 2>(1);
  const [amount, setAmount] = useState(pos.toPay > 0 ? String(pos.toPay / 100) : "");
  useEffect(() => {
    if (step !== 2) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { setStep(1); return true; });
    return () => sub.remove();
  }, [step]);

  const history = d.mine.length > 0 && (
    <>
      <SectionTitle>Your payments</SectionTitle>
      <Card>
        {d.mine.map((p, i) => (
          <PaymentRow key={p.id} p={p} teamId={team.id} first={i === 0} paidFor={paidForLabel(p, d.paidFor.get(p.id))}
            onChanged={() => refreshTeam(team.id, keys.pay(team.id))}
            title={p.direction === "out" ? "Paid back to you" : p.method === "write_off" ? "Written off" : paymentMethodLabel(p)}
            line={`${paidWhen(p.paid_at)}${p.utr ? `, UTR ${p.utr}` : ""}${p.pay_ref ? `, ref ${p.pay_ref}` : ""}${p.status === "rejected" && p.rejected_reason ? `. ${p.rejected_reason}` : ""}`} />
        ))}
      </Card>
    </>
  );

  // Just submitted: the amount beside the ball, where the payment stands, and the receipt.
  if (lastClaim) {
    return (
      // Its own page, so it opens at the top.
      <PavilionScreen flush key="receipt" testID="pay-screen" onRefresh={refetch} tabBar="teams" skyHeight={0}>
        <View testID="receipt">
          {/* Only behind the top, as on the website: over the whole page it was one flat grey. */}
          <View style={{ paddingBottom: 58 }}>
          <LinearGradient pointerEvents="none" colors={c.dark ? ["#04080b", "#10161e"] : ["#97a5b0", "#97a5b0", "#d5dee6"]} locations={c.dark ? [0, 1] : [0, 0.2, 1]}
            style={StyleSheet.absoluteFill} />
          <GroundHead space={[0, -40]} start={<View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 }}>
            <BackSky fallback={`/team/${team.id}`} /><T style={{ fontFamily: font.semibold, flexShrink: 1 }}>{team.name}</T></View>}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View accessibilityRole="header" accessibilityLabel="Payment sent, In Review" style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8 }}>
                  <ReviewIcon size={26} color={c.ink} /><T style={{ fontSize: 17, fontFamily: font.semibold }}>In Review</T>
                </View>
                <PhotoAmount paise={lastClaim.amount_paise} room={44} />
                <PhotoLine style={{ marginTop: 6 }}>Your payment time is locked.</PhotoLine>
              </View>
              {/* The owner's own picture of a ball. */}
              <Image source={BALL_PHOTO} accessibilityIgnoresInvertColors style={{ width: Math.min(172, u * 43), height: Math.min(172, u * 43), marginRight: -4, marginTop: 4 }} />
            </View>
          </GroundHead>
          </View>
          <GroundSheet style={{ marginTop: -34 }}>
            <PaymentSteps sentAt={clockTime(lastClaim.paid_at)} checker={first} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Button title="Let Them Know" icon={<WhatsAppIcon size={18} color={c.ctaInk} />} testID="let-them-know"
                  onPress={() => Linking.openURL(waLink(`Hi ${first}, I've paid my cricket dues for ${team.name}. It's In Review on CricSplit, please approve it.`))} />
              </View>
              <Pressable onPress={() => router.navigate("/home")} accessibilityRole="button"
                style={({ pressed }) => ({ minHeight: 56, paddingHorizontal: 28, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card,
                  alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}>
                <T style={{ fontFamily: font.bold, fontSize: 17 }}>Done</T>
              </Pressable>
            </View>
            <SectionTitle>Receipt</SectionTitle>
            <Card style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
              {[["To", payee.name], ["Team", team.name], ["Amount", formatRupees(lastClaim.amount_paise)], ["How", paymentMethodLabel(lastClaim)],
                ...(lastClaim.utr ? [["UTR", lastClaim.utr]] : []), ...(lastClaim.pay_ref ? [["Reference", lastClaim.pay_ref]] : []),
                ["Time locked", shortDateTime(lastClaim.paid_at)]].map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 16, paddingVertical: 6 }}>
                  <T style={{ color: c.muted, fontSize: 15 }}>{k}</T>
                  <T style={{ flex: 1, minWidth: 0, textAlign: "right", fontSize: 15, fontFamily: font.semibold, fontVariant: ["tabular-nums"] }}>{v}</T>
                </View>
              ))}
            </Card>
            {pos.toPay - lastClaim.amount_paise > 0 && !iCollect && (
              <Card style={{ marginTop: 12, paddingHorizontal: 20, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }} testID="still-owe">
                <T style={{ color: c.muted }}>You still owe{"  "}<T style={{ fontSize: 20, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(pos.toPay - lastClaim.amount_paise)}</T></T>
                <SmallButton primary title="Pay" onPress={() => void refetch().then(() => router.replace(`/team/${team.id}/pay`))} />
              </Card>
            )}
            {history}
          </GroundSheet>
        </View>
      </PavilionScreen>
    );
  }

  const paise = parseRupees(amount) ?? 0;
  return (
    <PavilionScreen flush testID="pay-screen" onRefresh={refetch} tabBar="teams" skyHeight={0}>
      <Ground photo="crease" height={95.38} room={87} top={
        <GroundHead space={[84, 174]} start={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 }}>
            <BackSky fallback={`/team/${team.id}`} onPress={step === 2 ? () => setStep(1) : undefined} />
            <View style={{ flexShrink: 1 }}>
              {paying ? <T style={{ fontFamily: font.semibold }} testID="pay-step">Step {step} of 2</T> : null}
              <T style={paying ? { fontSize: 14, fontFamily: font.medium, opacity: 0.85 } : { fontFamily: font.semibold }}>{team.name}</T>
            </View>
          </View>
        }>
          <View accessibilityRole="header" accessibilityLabel={iCollect ? "Team money" : "Pay your dues"} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 18 }}>
            {paying ? <Avatar name={payee.name} src={payee.avatar} size={26} /> : null}
            <PhotoLine>{iCollect ? "Team money you're holding" : paying ? `To ${payee.name}, ${payee.role.toLowerCase()}` : "Nothing left to pay"}</PhotoLine>
          </View>
          <PhotoAmount paise={paying ? paise : iCollect ? pos.holding : pos.toPay} room={64} testID="pay-amount" />
        </GroundHead>
      }>
        <GroundSheet>
          {step === 1 && (
            <>
              {iCollect ? (
                <Card style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
                  <T style={{ color: c.muted, fontSize: 15 }}>You collect this team&apos;s payments, so there&apos;s nothing for you to pay. Your own share comes out of what you collect.</T>
                </Card>
              ) : !paying && (
                <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 14 }}>
                  <Avatar name={payee.name} src={payee.avatar} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T style={{ fontFamily: font.semibold }}>{payee.name}</T>
                    <T style={{ color: c.muted, fontSize: 14 }}>{payee.role}, collects for {team.name}</T>
                  </View>
                </Card>
              )}
              {pos.pending > 0 && (
                <View style={{ marginTop: iCollect || !paying ? 12 : 0, marginBottom: 16, flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, backgroundColor: c.goldSoft, paddingHorizontal: 16, paddingVertical: 12 }}>
                  <ReviewIcon size={20} color={c.goldInk} />
                  <T style={{ flex: 1, color: c.goldInk, fontSize: 14 }}>{`${formatRupees(pos.pending)} you've paid is In Review. Your payment time is locked; ${first} will approve it.`}</T>
                </View>
              )}
              {pos.teamOwesMe > 0 && (
                <Card style={{ marginTop: 12, marginBottom: 16, paddingHorizontal: 20, paddingVertical: 16 }}>
                  <T style={{ color: c.muted, fontSize: 15 }}>
                    The team owes you {formatRupees(pos.teamOwesMe)}. {iCollect ? "You collect the payments, so keep it from what players pay." : `${first} will pay you back.`}
                  </T>
                </Card>
              )}
              {pos.passOn > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <SectionTitle first>Team money you&apos;re holding</SectionTitle>
                  <Card style={{ padding: 20, gap: 8 }}>
                    <T style={{ fontSize: 30, fontFamily: font.medium, fontVariant: ["tabular-nums"] }}>{formatRupees(pos.passOn)}</T>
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
                  {paying && <SectionTitle>Your dues</SectionTitle>}
                </View>
              )}
            </>
          )}
          {paying && <PayPanel d={d} step={step} amount={amount} setAmount={setAmount} tell={() => setStep(2)} onSent={onSent} />}
          {step === 1 && history}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

/** Where a payment just sent stands: Sent, In Review, Paid (owner, 25 Dec 2026). */
function PaymentSteps({ sentAt, checker }: { sentAt: string; checker: string }) {
  const c = useColors();
  const steps = [{ name: "Sent", line: sentAt }, { name: "In Review", line: `${checker} checks it` }, { name: "Paid", line: "Once approved" }];
  return (
    <Card style={{ marginBottom: 14, flexDirection: "row", paddingHorizontal: 8, paddingTop: 18, paddingBottom: 16 }} testID="payment-steps">
      {steps.map((x, i) => (
        <View key={x.name} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 8, paddingHorizontal: 4 }} accessibilityState={{ selected: i === 1 }}>
          {/* From this circle to the next, with the same small gap at both ends (owner, 30 Dec 2026: it stopped short). */}
          {i < 2 ? <View style={{ position: "absolute", left: "50%", width: "100%", top: 14, paddingHorizontal: 21 }}><View style={{ height: 2, borderRadius: 1, backgroundColor: i === 0 ? c.pitch : c.line }} /></View> : null}
          <View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
            i === 0 ? { backgroundColor: c.pitch } : i === 1 ? { backgroundColor: c.bail, borderWidth: 5, borderColor: c.bail + "40" } : { borderWidth: 2, borderColor: c.line, backgroundColor: c.field }]}>
            {i === 0 ? <CheckIcon size={15} strokeWidth={3.2} color={c.card} /> : i === 1 ? <ClockIcon size={14} strokeWidth={2.4} color="#fff" /> : null}
          </View>
          <T style={{ textAlign: "center", fontSize: 14, fontFamily: i === 1 ? font.bold : font.medium, color: i === 2 ? c.muted : c.ink }}>{x.name}</T>
          <T style={{ marginTop: -6, textAlign: "center", fontSize: 12.5, color: c.muted }}>{x.line}</T>
        </View>
      ))}
    </Card>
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

/** Step 1, the QR code; step 2, tell the collector (website PayPanel.tsx). */
function PayPanel({ d, step, amount, setAmount, tell, onSent }: {
  d: PayData; step: 1 | 2; amount: string; setAmount: (v: string) => void; tell: () => void; onSent: () => void;
}) {
  const c = useColors();
  const { team, payee, pos, payRef, openMatches } = d;
  const first = payee.name.split(" ")[0];
  const full = String(pos.toPay / 100);
  const [part, setPart] = useState(false);
  const [how, setHow] = useState("");
  const [utr, setUtr] = useState("");
  // Section T: the screenshot is the main proof for UPI; the UTR is the fallback (either, or both).
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUtr, setShowUtr] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<InputRef>(null);
  const paise = parseRupees(amount) ?? 0;
  const cash = how === "cash";
  const utrOk = utr === "" || isValidUtr(utr);
  const proven = proof !== null || (utr !== "" && isValidUtr(utr));
  const ready = paise > 0 && how !== "" && !uploading && (cash || (utrOk && proven));

  /** Whether it went. The slide stays green until this screen shows the payment In Review, which needs its new data first. */
  async function submit(): Promise<boolean> {
    thunk();
    setError(null);
    const r = await claimPayment({ teamId: team.id, amount, how, utr, proof: cash ? null : proof?.path ?? null });
    if (r.error) {
      warning();
      setError(r.error);
      return false;
    }
    success();
    // The news is fetched meanwhile, and shown only once the tick was seen: shown at once, "Nothing left to pay" flashed by first.
    void Promise.all([loadPay(team.id).catch(() => null), tickSeen()]).then(([news]) => {
      onSent();
      if (news) queryClient.setQueryData(keys.pay(team.id), news);
      void refreshTeam(team.id, "none");
    });
    return true;
  }

  const paid = (
    <View style={{ flex: 1 }}><Button title="I've Paid" disabled={paise <= 0} onPress={tell} testID="ive-paid" /></View>
  );
  const heading = (t: string) => <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4, marginBottom: 12, textTransform: "capitalize" }}>{t}</Text>;

  if (step === 1) {
    return (
      <View accessibilityLabel={`Pay ${payee.name}`}>
        <GlassTabs items={[{ id: "full", label: "Full Amount", testID: "amount-full" }, { id: "part", label: "Part of It", testID: "amount-part" }]} value={part ? "part" : "full"}
          onChange={(v) => { if (v === "full") { setPart(false); setAmount(full); } else if (!part) { setPart(true); setAmount(""); setTimeout(() => box.current?.focus(), 50); } }}
          style={{ marginBottom: 15 }} />
        {part && (
          <View style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, paddingHorizontal: 16, paddingVertical: 6 }}>
              <Text style={{ color: c.muted, fontFamily: font.thin, fontSize: 24 }}>₹</Text>
              <TextInput ref={box} value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.,]/g, ""))} keyboardType="decimal-pad" accessibilityLabel="Amount to pay"
                testID="pay-amount-input" style={{ flex: 1, minWidth: 0, color: c.ink, fontFamily: font.thin, fontSize: 36, paddingVertical: 2 }} />
            </View>
            {paise > 0 && paise < pos.toPay && <T style={{ paddingHorizontal: 6, paddingTop: 8, color: c.muted, fontSize: 14 }}>You'll still owe {formatRupees(pos.toPay - paise)} after this.</T>}
          </View>
        )}
        {payee.upiForLink ? (
          <>
            {payee.upiChangedAt && <View style={{ marginBottom: 16 }}><UpiChanged name={payee.name} role={payee.role} at={payee.upiChangedAt} /></View>}
            <PayByQr payTo={first} ticket={{ upiMasked: payee.upiMasked, role: payee.role, next: paid }}
              payment={{ upiId: payee.upiForLink, payeeName: payee.name, amountPaise: paise, payRef,
                note: payNote({ payRef, team: team.name, matches: matchesCovered(openMatches, paise) }) }} />
          </>
        ) : (
          <>
            <View style={{ marginBottom: 16 }}><Note>{`${payee.name} hasn't added a UPI ID yet. Pay them in cash or ask for their UPI ID; they record cash payments themselves.`}</Note></View>
            <View style={{ flexDirection: "row" }}>{paid}</View>
          </>
        )}
        <Hint style={{ marginTop: 12, textAlign: "center" }}>{first} only knows once you tap I&apos;ve Paid and submit.</Hint>
      </View>
    );
  }

  return (
    <View style={{ gap: 20 }} accessibilityLabel={`Tell ${first} you've paid`}>
      <View>
        {heading("How did you pay?")}
        <View accessibilityRole="radiogroup" accessibilityLabel="How did you pay?" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
          {PAY_OPTIONS.map((o) => {
            const on = how === o.value;
            return (
              <Pressable key={o.value} onPress={() => { tick(); setHow(o.value); }} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`how-${o.value}`}
                style={({ pressed }) => ({ width: "32.3%", minHeight: 46, paddingHorizontal: 4, borderRadius: 999, borderWidth: 1, borderColor: on ? c.cta : c.line,
                  backgroundColor: on ? c.cta : c.card, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}>
                <Text style={{ color: on ? c.ctaInk : c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize", textAlign: "center" }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {how !== "" && !cash && (
        <View style={{ gap: 12 }}>
          {heading("Show that you paid")}
          <ProofPicker teamId={team.id} value={proof} onUploading={setUploading} hint={PROOF_TEXT.hint}
            onChange={(p, removed) => { setProof(p); if (removed) setShowUtr(true); }} />
          {showUtr || utr !== "" ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15 }}>{`UPI reference (UTR)${proof ? ", optional" : ""}`}</Text>
                <InfoTip id="utr" label="the UTR" />
              </View>
              <TextInput value={utr} onChangeText={(t) => setUtr(cleanUtr(t))} keyboardType="number-pad" placeholder="12-digit number" placeholderTextColor={c.muted + "b3"}
                accessibilityLabel={`UPI reference (UTR)${proof ? ", optional" : ""}`} testID="utr"
                style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, borderRadius: 18, paddingHorizontal: 16, fontSize: 17, letterSpacing: 1.5, color: c.ink }} />
              <Hint>{utr.length > 0 && utr.length < 12 ? `${utr.length} of 12 digits` : "It's in the payment's details in your UPI app."}</Hint>
            </View>
          ) : (
            <Press onPress={() => setShowUtr(true)} accessibilityRole="button" hitSlop={8} testID="utr-instead" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 6 }}>
              <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15, textDecorationLine: "underline" }}>{PROOF_TEXT.utrInstead}</T>
            </Press>
          )}
          {!proven && !uploading ? <Hint testID="proof-needed" style={{ paddingHorizontal: 6 }}>{PROOF_TEXT.needOne}</Hint> : null}
        </View>
      )}
      {cash && <Hint style={{ paddingHorizontal: 6 }}>{first} will approve it once they have the cash.</Hint>}
      <ErrorText>{error}</ErrorText>
      <SlideSubmit title={ready ? `Submit ${formatRupees(paise)} for review` : how === "" ? "Choose How You Paid" : uploading ? "Uploading…" : "Add Your Proof First"}
        busyTitle="Sending…" savedTitle="Payment Sent" disabled={!ready} onSubmit={submit} testID="submit-payment" />
      <Hint style={{ textAlign: "center", paddingHorizontal: 8 }}>
        Your payment time is locked the moment you submit. It shows In Review until {first} approves it, and your Form uses the time you paid.
      </Hint>
    </View>
  );
}

