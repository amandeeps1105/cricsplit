import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { todayIST } from "@shared/format";
import { doubtText } from "@shared/doubts";
import { formatRupees, parseRupees } from "@shared/money/split";
import { useSaveKey } from "@/lib/save-key";
import { ProofPicker, ProofView } from "@/components/Proof";
import { RecordCheck, type RecordCheckWords } from "@/components/RecordCheck";
import { ReadNote, SharedPicture } from "@/components/SharedPicture";
import { discardProof, type PickedProof } from "@/lib/proof";
import { useBackToSender } from "@/lib/back-to-sender";
import { finishShared, sendShared, useShared, type Shared } from "@/lib/shared-picture";
import { startAmount } from "@shared/receipt";
import { openMatchLabel, openMatches, recordCheckText, type OpenDue } from "@shared/record";
import { PlayerName } from "@/components/PlayerCard";
import { forMatchesText, matchesInReview, owedForText, owedParts, reviewMatchesText } from "@shared/dues-by-match";
import { PROOF_TEXT, proofStatus } from "@shared/proof";
import { paidWhen, REVERSE_LOCKED_NOTE, reversible, takenBackText, undoable, whoLabel, type PaymentRow } from "@shared/payments";
import { HINTS, LIMITS } from "@shared/text-rules";
import { paymentMethodLabel, recordedApp } from "@shared/upi";
import { HeaderBell } from "@/components/HeaderBell";
import { BackSky, Fold, GlassTabs, Ground, GroundHead, GroundSheet, PhotoAmount, PhotoLine, Ticket } from "@/components/ground";
import { CalendarIcon, CheckIcon } from "@/components/icons";
import { success, warning } from "@/lib/haptics";
import { DateField } from "@/components/match-kit";
import { PayBackList } from "@/components/PayBackList";
import { Avatar, Button, Card, Chip, ConfirmButton, EmptyState, ErrorText, Field, Hint, Loading, Note, PavilionScreen, SectionTitle, Select, SmallButton, T } from "@/components/pavilion";
import * as A from "@/lib/actions";
import { ReportSteps } from "@/components/ReportSteps";
import type { ReportMatches } from "@shared/reports";
import { loadTeamPayments, type TeamDispute, type TeamPaymentsData } from "@/lib/data";
import { keys, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";
import { Press } from "@/components/Press";

/** A team's Payments (src/app/teams/[id]/payments/page.tsx): approve, record payments and refunds, the history. */
export default function TeamPayments() {
  const { id, shared } = useLocalSearchParams<{ id: string; shared?: string }>();
  // Opened with a screenshot shared from another app (src/app/shared.tsx): leaving this screen drops it.
  const sharedId = Number(shared) || 0;
  useEffect(() => () => { if (sharedId) finishShared(sharedId); }, [sharedId]);
  const q = useQuery({ queryKey: keys.teamPayments(id), queryFn: () => loadTeamPayments(id) });
  useScreenTiming("/app/team/[id]/payments", !!q.data);
  if (q.data === null) return <Redirect href="/teams" />;
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back title="Payments" />;
  // Players see their own Pay screen instead.
  if (!q.data.allowed) return <Redirect href={`/team/${id}/pay`} />;
  return <Payments d={q.data} refetch={() => q.refetch()} start={sharedId ? "record" : "review"} sharedId={sharedId} />;
}

type Tab = "review" | "pay-back" | "record";

function Payments({ d, refetch, start, sharedId }: { d: TeamPaymentsData; refetch: () => Promise<unknown>; start: Tab; sharedId: number }) {
  // While the shared screenshot is still here, Back goes to the app it came from.
  const waiting = useShared();
  const fromShare = sharedId > 0 && waiting.status === "picture" && waiting.id === sharedId;
  const backToSender = useBackToSender(fromShare);
  const c = useColors();
  const { team, adminOnly, collector, myId, holding, owed, holders, cashFrom, owing } = d;
  const teamId = team.id;
  const name = new Map(d.roster.map((r) => [r.player_id, r.full_name]));
  const photo = new Map(d.roster.map((r) => [r.player_id, r.avatar_url]));
  const pending = d.payments.filter((p) => p.status === "claimed");
  const history = d.payments.filter((p) => p.status !== "claimed");
  // The latest 3, then 10 more at a time (owner, 25 Dec 2026).
  const [shown, setShown] = useState(3);
  const [tab, setTab] = useState<Tab>(start);
  // Money In Review counts as paid for Record a payment (4aa), as the database's advance check counts it.
  const inReviewBy = new Map<string, { paise: number; first: string }>();
  for (const p of pending) {
    if (p.direction !== "in") continue;
    const cur = inReviewBy.get(p.player_id);
    inReviewBy.set(p.player_id, { paise: (cur?.paise ?? 0) + p.amount_paise, first: cur?.first ?? p.id });
  }
  const leftToPay = (x: { player_id: string; net_paise: number }) => x.net_paise - (inReviewBy.get(x.player_id)?.paise ?? 0);
  // Players who owe but sent all of it for review: approve that instead of recording it again.
  const waitingReview = cashFrom.filter((x) => x.net_paise > 0 && inReviewBy.has(x.player_id) && leftToPay(x) <= 0);
  const recordFrom = d.advanceOpen ? cashFrom : cashFrom.filter((x) => leftToPay(x) > 0);
  // "Approve it instead": over to Review and across to his ticket.
  const [focus, setFocus] = useState<{ index: number; at: number } | null>(null);
  const showReview = (paymentId: string) => {
    setTab("review");
    setFocus((f) => ({ index: Math.max(0, pending.findIndex((p) => p.id === paymentId)), at: (f?.at ?? 0) + 1 }));
  };
  const collectorName = name.get(collector) ?? "The treasurer";
  const collectorFirst = collectorName.split(" ")[0];
  const iCollect = collector === myId;
  const [now] = useState(() => Date.now());
  const owedTotal = owed.reduce((s, x) => s - x.net_paise, 0);
  const held0 = Math.max(0, holding);
  const reviewFor = matchesInReview(d.openDues, pending);
  // Where the team money stands, in a sentence (top of Pay Back).
  const moneyNote = holding > 0
    ? owed.length > 0 ? "Use it to pay back players who paid upfront." : "Team money, kept for the next match's costs."
    : holding < 0 ? `The team still owes ${iCollect ? "you" : collectorFirst} ${formatRupees(-holding)}. It's covered as players pay.` : "All square.";
  const quiet = (t: React.ReactNode, testID?: string) => <T testID={testID} style={{ textAlign: "center", color: c.muted, fontSize: 15 }}>{t}</T>;

  const historySection = (
    <>
      <SectionTitle>History</SectionTitle>
      {history.length === 0 ? <EmptyState title="No payments yet">Every payment you approve, record or turn down is kept here.</EmptyState> : (
        <>
          <Card>
            {history.slice(0, shown).map((p, i) => <HistoryRow key={p.id} p={p} first={i === 0} name={name.get(p.player_id) ?? "Former player"} known={name.has(p.player_id)} teamId={teamId} now={now}
              admin={d.admin} canReverse={d.admin || d.reverseOpen} until={d.reverseUntil.get(p.id)} forText={forMatchesText(d.paidFor.get(p.id) ?? [])} photo={photo.get(p.player_id) ?? null} />)}
          </Card>
          {history.length > shown && (
            <Pressable onPress={() => setShown((n) => n + HISTORY_STEP)} accessibilityRole="button" testID="history-more"
              style={({ pressed }) => ({ marginTop: 8, minHeight: 48, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: "center", justifyContent: "center",
                transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15, textTransform: "capitalize" }}>{`Show ${Math.min(HISTORY_STEP, history.length - shown)} more`}</Text>
            </Pressable>
          )}
          {d.reverseOpen && !adminOnly && <View style={{ marginTop: 12 }}>{quiet("Reverse a payment within 3 weeks if it was a mistake.")}</View>}
        </>
      )}
    </>
  );

  const review = (
    <>
      {pending.length === 0 ? (
        <EmptyState title="Nothing in review">When a player submits a payment, it shows up here for you to check.</EmptyState>
      ) : (
        <>
          {pending.length > 1 && <View style={{ marginBottom: 4 }}>{quiet(`${pending.length} payments to check. Swipe for the next one.`)}</View>}
          <Deck items={pending} focus={focus} render={(p, i) => (
            <ReviewCard key={p.id} p={p} index={i} total={pending.length} name={name.get(p.player_id) ?? "Former player"} known={name.has(p.player_id)} photo={photo.get(p.player_id) ?? null}
              thumb={d.proofThumbs.get(p.id) ?? null} forText={reviewMatchesText(reviewFor.get(p.id) ?? [])} cashTo={iCollect ? "you" : collectorFirst}
              doubt={doubtText((d.doubts ?? []).filter((x) => x.payment_id === p.id), { who: name.get(p.player_id) ?? "the player", recording: false })}
              notReceived={d.notReceived.get(p.player_id) ?? 0} takenBack={d.takenBack.get(p.player_id) ?? 0} adminOnly={adminOnly} teamId={teamId} />
          )} />
        </>
      )}
      {historySection}
      {d.disputes.length > 0 && <Disputes disputes={d.disputes} matches={d.disputeMatches} />}
    </>
  );

  const payBackTab = (
    <>
      {quiet(<>{iCollect ? "You're" : `${collectorName} is`} holding <T style={{ fontFamily: font.semibold, fontSize: 15 }}>{formatRupees(held0)}</T>. {moneyNote}</>, "holding-note")}
      {holders.length === 0 && owed.length === 0 && (
        <View style={{ marginTop: 16 }}><EmptyState title="Nobody to pay back">Players who pay a cost upfront show up here.</EmptyState></View>
      )}
      {holders.length > 0 && (
        <>
          <SectionTitle>Team Money Held by Others</SectionTitle>
          <Hint style={{ marginBottom: 10, paddingHorizontal: 6 }}>
            Money a former treasurer (or anyone else) collected stays with them until they hand it over or pay players back. When you receive it, record it here.
          </Hint>
          <View style={{ gap: 10 }}>{holders.map((h) => <Holder key={h.player_id} h={h} photo={photo.get(h.player_id) ?? null} teamId={teamId} />)}</View>
        </>
      )}
      {owed.length > 0 && (
        <>
          <SectionTitle>Pay Players Back</SectionTitle>
          <Hint style={{ marginBottom: 10, paddingHorizontal: 6 }}>
            {`The team owes these players for costs they paid upfront. Pay them from the team money${iCollect ? " you're holding" : ` ${collectorFirst} is holding`}, then mark it paid back.`}
            {holding > 0 && holding < owedTotal ? ` Right now that's ${formatRupees(holding)}, so you may need to pay part now and the rest later.` : ""}
          </Hint>
          <PayBackList teamId={teamId} teamName={team.name} holdingHint={iCollect} upi={d.payBackUpi} holdingPaise={holding}
            owed={owed.map((x) => ({ player_id: x.player_id, full_name: x.full_name, avatar_url: photo.get(x.player_id) ?? null, owed_paise: -x.net_paise,
              for_text: owedForText(owedParts(d.owedBack, x.player_id)) }))} />
          <OtherRefund teamId={teamId} owed={owed} />
        </>
      )}
    </>
  );

  const recordTab = (
    <>
      <View style={{ marginBottom: 16 }}>{quiet("For cash, or UPI a player sent you directly.")}</View>
      {/* With "Players can pay in advance" off, only players who owe are listed, and with nobody owing the form gives way to a note. */}
      {waitingReview.length > 0 && (
        <Card style={{ marginBottom: 16, paddingHorizontal: 18 }} testID="record-in-review">
          {waitingReview.map((x, i) => (
            <View key={x.player_id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <Avatar name={x.full_name} src={photo.get(x.player_id) ?? null} size={46} top />
              <View style={{ flex: 1, minWidth: 160 }}>
                <T style={{ fontFamily: font.semibold }}>{x.full_name}</T>
                <T style={{ color: c.muted, fontSize: 14 }}>{`${formatRupees(inReviewBy.get(x.player_id)!.paise)} In Review. Paid you another way? You can approve it as that.`}</T>
              </View>
              <SmallButton title="Approve it instead" onPress={() => showReview(inReviewBy.get(x.player_id)!.first)} testID={`approve-instead-${x.player_id}`} />
            </View>
          ))}
        </Card>
      )}
      {!d.advanceOpen && recordFrom.length === 0 ? (
        waitingReview.length > 0 ? null : (
          <Card style={{ paddingHorizontal: 24, paddingVertical: 34 }} testID="record-none">
            <T style={{ textAlign: "center", fontSize: 18, fontFamily: font.semibold }}>Nobody owes the team anything right now.</T>
            <T style={{ textAlign: "center", color: c.muted, fontSize: 15, marginTop: 4 }}>You can record a payment once a match is finalized and someone owes.</T>
          </Card>
        )
      ) : (
        <RecordPayment teamId={teamId} cashFrom={recordFrom} owing={new Set(owing.map((x) => x.player_id))} dues={d.openDues}
          inReviewTotal={new Map([...inReviewBy].map(([k, v]) => [k, v.paise]))}
          inReview={pending.reduce((m, p) => (p.direction === "in" ? m.set(p.player_id, [...(m.get(p.player_id) ?? []), p.amount_paise]) : m), new Map<string, number[]>())} />
      )}
    </>
  );

  const line = { color: c.ink, opacity: 0.85 };
  return (
    <PavilionScreen flush testID="team-payments-screen" onRefresh={refetch} tabBar="teams" skyHeight={0}>
      <Ground photo="bails" height={101} room={84} soft top={
        <GroundHead back backTo={`/team/${teamId}`} start={fromShare ? <BackSky onPress={backToSender} /> : undefined} bell={<HeaderBell />} space={[82, 173]}>
          <View style={{ paddingTop: 14 }} accessibilityRole="header" accessibilityLabel={`Payments, ${team.name}`}>
            {/* Nothing to check: the team money instead of a large ₹0 (owner, 24 Dec 2026). */}
            <PhotoLine style={line}>
              {pending.length > 0 ? `To check, ${pending.length} payment${pending.length === 1 ? "" : "s"}` : iCollect ? "Team money you're holding" : `Team money ${collectorFirst} is holding`}
            </PhotoLine>
            <PhotoAmount paise={pending.length > 0 ? pending.reduce((t, p) => t + p.amount_paise, 0) : held0} testID="collect-amount" />
            <PhotoLine style={line}>
              {pending.length > 0 ? `${iCollect ? "You're" : `${collectorFirst} is`} holding ${formatRupees(held0)}` : "Nothing to check"}
            </PhotoLine>
          </View>
        </GroundHead>
      }>
        <GroundSheet>
          {adminOnly ? (
            <>
              <View style={{ marginBottom: 16 }}>
                <Note>You're viewing as admin. You can mark payments not received, reverse them, or undo either; approving and recording stay with the captain and treasurer.</Note>
              </View>
              {review}
            </>
          ) : (
            <>
              <GlassTabs value={tab} onChange={setTab} style={{ marginBottom: 16 }}
                items={[{ id: "review", label: "Review", count: pending.length || undefined, testID: "tab-review" }, { id: "pay-back", label: "Pay Back", testID: "tab-pay-back" },
                  { id: "record", label: "Record", testID: "tab-record" }]} />
              {tab === "review" ? review : tab === "pay-back" ? payBackTab : recordTab}
            </>
          )}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

/** Payments to check, one big card at a time, swiped like a deck. `focus` swipes to a card ("Approve it instead"). */
function Deck<T>({ items, render, focus }: { items: T[]; render: (item: T, i: number) => React.ReactNode; focus?: { index: number; at: number } | null }) {
  const { width } = useWindowDimensions();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardW = Math.round((width - 32) * 0.88);
  useEffect(() => {
    if (focus) ref.current?.scrollTo({ x: focus.index * (cardW + 12), animated: true });
  }, [focus, cardW]);
  if (items.length === 1) return <>{render(items[0], 0)}</>;
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 12} decelerationRate="fast"
      style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }} accessibilityLabel="Payments to check">
      {items.map((it, i) => <View key={i} style={{ width: cardW }}>{render(it, i)}</View>)}
    </ScrollView>
  );
}

function ReviewCard({ p, index, total, name, known, photo, notReceived, takenBack, adminOnly, teamId, thumb, forText, cashTo, doubt }: {
  p: PaymentRow; index: number; total: number; name: string; known: boolean; photo: string | null; notReceived: number; takenBack: number;
  adminOnly: boolean; teamId: string; thumb: string | null;
  /** Which match(es) the money is for: "Infosys, 21 Dec". */
  forText: string | null;
  /** "This looks like the screenshot used for Ammy's payment…" */
  doubt: string | null;
  /** Who the cash went to: "you" or the collector's first name. */
  cashTo: string;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [otherWay, setOtherWay] = useState(false);
  const other = p.method === "upi" ? "cash" : "upi";
  async function approve(method?: "cash" | "upi") {
    setBusy(true);
    const r = await A.confirmPayment(p.id, method);
    setBusy(false);
    if (r.error) {
      // He took it back just before the tap (4ad): say so and reload, so the card goes.
      if (tookItBack(r.error)) void refreshTeam(teamId, keys.teamPayments(teamId));
      warning();
      return Alert.alert("Couldn't do that", r.error);
    }
    success();
    setDone(true);
    void refreshTeam(teamId, "none");
  }
  if (done) {
    return (
      <Card style={{ padding: 16 }} testID={`review-${p.id}`}>
        <Note tone="green" role="status">{`Approved. ${name.split(" ")[0]}'s payment counts now.`}</Note>
      </Card>
    );
  }
  const stubLine = { color: "rgba(255,255,255,0.85)", fontSize: 13, textAlign: "center" as const };
  return (
    <View testID={`review-${p.id}`}>
      {/* Cash has its own line and its own ⓘ: there's no bank to look in (owner, 25 Dec 2026). */}
      <View style={{ marginBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap" }} testID="check-line">
        <T style={{ color: c.muted, fontSize: 15, textAlign: "center" }}>
          {p.method !== "cash" ? "Check it arrived, then approve" : cashTo === "you" ? "Got the cash in hand? Approve it" : `Has ${cashTo} got the cash? Approve it`}
        </T>
        {p.method === "cash" ? <InfoTip id="cashInReview" label="a cash payment In Review" /> : <InfoTip id="inReview" label="In Review" />}
      </View>
      <Ticket stub={
        <View style={{ alignItems: "center", gap: 10 }} testID={p.method === "upi" ? "proof-row" : undefined}>
          <T style={{ color: "#fff", fontSize: 15, fontFamily: font.semibold, textAlign: "center" }}>{paymentMethodLabel(p)}</T>
          {p.utr ? <T style={stubLine}>UTR{"\n"}<T style={{ color: "#fff", fontSize: 13, fontFamily: font.semibold, fontVariant: ["tabular-nums"] }}>{p.utr.replace(/(\d{6})(?=\d)/g, "$1\n")}</T></T> : null}
          {p.pay_ref ? <T style={stubLine} testID="pay-ref">Note{"\n"}<T style={{ color: "#fff", fontSize: 13, fontFamily: font.semibold }}>{p.pay_ref}</T></T> : null}
          {p.method === "upi" && (thumb
            ? <ProofView paymentId={p.id} thumbUrl={thumb} label={`Payment screenshot from ${name}`} />
            : <T style={stubLine} testID="no-proof">{PROOF_TEXT.none}</T>)}
        </View>
      }>
        <T style={{ color: c.muted, fontSize: 14 }}>{p.method !== "cash" ? "Look for this in your bank" : `Cash given to ${cashTo}`}</T>
        <Text style={{ marginTop: 6, color: c.ink, fontFamily: font.light, fontSize: 36, letterSpacing: -1.4, fontVariant: ["tabular-nums"] }}>{formatRupees(p.amount_paise)}</Text>
        <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar name={name} src={photo} size={36} top />
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* Tap a name for the player's card (4z); former players stay plain text. */}
            <PlayerName teamId={teamId} playerId={known ? p.player_id : null} name={name} style={{ fontFamily: font.semibold, fontSize: 15 }} testID={`review-name-${p.id}`} />
            <T style={{ color: c.muted, fontSize: 14 }}>Paid {paidWhen(p.paid_at)}</T>
          </View>
        </View>
        {forText ? (
          <T style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10, color: c.muted, fontSize: 14 }} testID="review-for">
            For <T style={{ color: c.ink, fontFamily: font.semibold, fontSize: 14 }}>{forText}</T>
          </T>
        ) : null}
        {total > 1 ? <T style={{ marginTop: 12, color: c.muted, fontSize: 14 }}>{index + 1} of {total}</T> : null}
      </Ticket>
      {doubt ? <View style={{ marginTop: 12 }}><Note testID="payment-doubt">{doubt}</Note></View> : null}
      {p.method === "upi" && thumb && p.proof_changes ? <T style={{ marginTop: 8, textAlign: "center", color: c.muted, fontSize: 14 }}>{PROOF_TEXT.changed}</T> : null}
      {notReceived > 0 && (
        <T style={{ marginTop: 8, textAlign: "center", color: c.owe, fontFamily: font.semibold, fontSize: 14 }}>
          {notReceived} earlier payment{notReceived === 1 ? "" : "s"} not received
        </T>
      )}
      {takenBack > 0 && <T style={{ marginTop: 4, textAlign: "center", color: c.muted, fontSize: 14 }} testID="taken-back-count">{takenBackText(takenBack)}</T>}
      <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        {!adminOnly && (
          <Pressable onPress={() => void approve()} disabled={busy} accessibilityRole="button" accessibilityLabel="Approve" testID="approve"
            style={({ pressed }) => ({ flex: 1, minHeight: 52, borderRadius: 999, backgroundColor: c.cta, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {busy ? null : <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.ctaInk, alignItems: "center", justifyContent: "center" }}><CheckIcon size={14} strokeWidth={3} color={c.cta} /></View>}
              <Text style={{ color: c.ctaInk, fontFamily: font.bold, fontSize: 17 }}>{busy ? "Approving…" : "Approve"}</Text>
            </View>
          </Pressable>
        )}
        <Reject paymentId={p.id} teamId={teamId} label="Not received" />
      </View>
      {/* He picked UPI but handed over cash, or the other way round (4aa): approve it as what really happened. */}
      {!adminOnly && (p.method === "upi" || p.method === "cash") && (
        <View style={{ marginTop: 10, alignItems: "center" }} testID="approve-other-way">
          <Press onPress={() => setOtherWay((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: otherWay }} hitSlop={6} style={{ minHeight: 44, justifyContent: "center" }}>
            <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15, textDecorationLine: "underline" }}>{`Paid ${other === "cash" ? "in cash" : "by UPI"} instead?`}</T>
          </Press>
          {otherWay && (
            <View style={{ marginTop: 6, gap: 8, alignSelf: "stretch" }}>
              <Hint>
                {`${name.split(" ")[0]} said ${paymentMethodLabel(p)}. If you got the money ${other === "cash" ? "in cash" : "by UPI"}, approve it that way so the history is right. The amount and payment time stay the same.`}
              </Hint>
              <SmallButton title={busy ? "…" : `Approve as ${other === "cash" ? "cash" : "UPI"}`} disabled={busy} onPress={() => void approve(other)} testID="approve-as" />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** The player took this payment back before the captain's tap (4ad; the database's words). */
const tookItBack = (error: string) => /took this payment back/i.test(error);

/**
 * "Not received" (In Review) or "Reverse" (approved), with a short reason (RejectControl.tsx).
 * Reversing a player's own submission asks whether the money never arrived (a late mark) or it was a mistake.
 */
function Reject({ paymentId, teamId, label, small, askWhy }: { paymentId: string; teamId: string; label: string; small?: boolean; askWhy?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<"never_arrived" | "mistake" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return small ? (
      <Press onPress={() => setOpen(true)} accessibilityRole="button" hitSlop={8} testID="reverse">
        <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12, textTransform: "capitalize" }}>{label}</Text>
      </Press>
    ) : <SmallButton title={label} onPress={() => setOpen(true)} testID="not-received" />;
  }
  async function send() {
    if (!reason.trim()) return setError("Add a short reason.");
    if (askWhy && !why) return setError("Choose why you're reversing it.");
    setBusy(true);
    setError(null);
    const r = await A.rejectPayment(paymentId, reason, askWhy ? why === "never_arrived" : true);
    setBusy(false);
    if (r.error) {
      if (tookItBack(r.error)) void refreshTeam(teamId, keys.teamPayments(teamId));
      return setError(r.error);
    }
    setOpen(false);
    void refreshTeam(teamId, keys.teamPayments(teamId));
  }
  const option = (v: "never_arrived" | "mistake", title: string, hint: string) => (
    <Press key={v} onPress={() => setWhy(v)} accessibilityRole="radio" accessibilityState={{ checked: why === v }} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
      <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: why === v ? c.ink : c.line, alignItems: "center", justifyContent: "center" }}>
        {why === v ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.ink }} /> : null}
      </View>
      <T style={{ flex: 1, fontSize: 14 }}><T style={{ fontFamily: font.bold, fontSize: 14 }}>{title}</T> <T style={{ color: c.muted, fontSize: 14 }}>{hint}</T></T>
    </Press>
  );
  return (
    <View style={{ width: "100%", gap: 8 }}>
      {askWhy && (
        <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Why are you reversing it?">
          <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12 }}>Why are you reversing it?</T>
          {option("never_arrived", "The money never arrived.", "Counts as a late mark on their Form.")}
          {option("mistake", "My mistake (wrong player or amount).", "No effect on their Form.")}
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <TextInput value={reason} onChangeText={setReason} maxLength={200} autoFocus placeholderTextColor={c.muted} testID="reject-reason"
          placeholder={askWhy ? "Reason, e.g. Approved the wrong player" : "Reason, e.g. Not in my account"}
          style={{ flex: 1, minWidth: 160, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, fontFamily: font.medium, color: c.ink }} />
        <SmallButton danger title={label} busy={busy} onPress={() => void send()} testID="reject-send" />
        <Press onPress={() => setOpen(false)} hitSlop={8}><Text style={{ color: c.muted, fontSize: 14 }}>Cancel</Text></Press>
      </View>
      {label === "Not received" && (
        <T style={{ color: c.muted, fontSize: 12 }}>The payment is removed and counts as a late mark on their Form. Check your account first. You can undo this for 7 days.</T>
      )}
      {error ? <T style={{ color: c.owe, fontSize: 12 }}>{error}</T> : null}
    </View>
  );
}

/** Someone other than the collector holding team money: record what you received from them. */
function Holder({ h, photo, teamId }: { h: TeamPaymentsData["holders"][number]; photo: string | null; teamId: string }) {
  const c = useColors();
  const [part, setPart] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  async function receive(method: "upi" | "cash", amt: string, key: string) {
    setBusy(key);
    const r = await A.recordHandover({ teamId, from: h.player_id, amount: amt, method });
    setBusy(null);
    if (r.error) return Alert.alert("Couldn't do that", r.error);
    Alert.alert("Recorded", `You received ${amt === (h.passOn / 100).toFixed(2) ? formatRupees(h.passOn) : `₹${amt}`} from ${h.full_name.split(" ")[0]}.`);
    void refreshTeam(teamId, "none");
  }
  const full = (h.passOn / 100).toFixed(2);
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={h.full_name} src={photo} size={38} top />
        <View style={{ flex: 1 }}>
          <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{h.full_name}</T>
          <T style={{ color: c.muted, fontSize: 12 }}>
            {h.passOn < h.held_paise ? `Holds ${formatRupees(h.held_paise)}; keeps ${formatRupees(h.held_paise - h.passOn)} the team owes them` : "Holding team money to pass on"}
          </T>
        </View>
        <T style={{ fontFamily: font.bold, fontSize: 20 }}>{formatRupees(h.passOn)}</T>
      </View>
      <View style={{ marginTop: 12, paddingLeft: 50, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <SmallButton primary title={`Received ${formatRupees(h.passOn)} by UPI`} busy={busy === "upi"} disabled={!!busy} onPress={() => void receive("upi", full, "upi")} />
        <SmallButton title="Received in cash" busy={busy === "cash"} disabled={!!busy} onPress={() => void receive("cash", full, "cash")} />
      </View>
      <Press onPress={() => setPart((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: part }} style={{ marginTop: 8, paddingLeft: 50 }}>
        <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12 }}>Received only part of it?</Text>
      </Press>
      {part && (
        <View style={{ marginTop: 8, paddingLeft: 50, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <TextInput value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" placeholder="₹" accessibilityLabel="Amount received"
            placeholderTextColor={c.muted} style={{ width: 110, borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: c.ink, fontFamily: font.medium }} />
          <SmallButton title="By UPI" busy={busy === "pupi"} disabled={!!busy} onPress={() => void receive("upi", amount, "pupi")} />
          <SmallButton title="In cash" busy={busy === "pcash"} disabled={!!busy} onPress={() => void receive("cash", amount, "pcash")} />
        </View>
      )}
    </Card>
  );
}

/** "Paid a different amount, or on another day?": record any refund, with an optional UPI screenshot (T2). */
function OtherRefund({ teamId, owed }: { teamId: string; owed: TeamPaymentsData["owed"] }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"upi" | "cash">("upi");
  const [date, setDate] = useState(todayIST());
  const [check, setCheck] = useState<RecordCheckWords | null>(null);
  const [saved, setSaved] = useState<{ title: string; line: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const s = usePlayerProof();
  const name = (id: string) => owed.find((x) => x.player_id === id)?.full_name ?? "the player";
  function review() {
    setError(null);
    const paise = parseRupees(amount);
    if (!s.player) return setError("Choose the player.");
    if (!paise || paise <= 0) return setError("Enter the amount.");
    setCheckError(null);
    setCheck(recordCheckText({ direction: "out", amount: paise, who: name(s.player), upi: method === "upi", hasProof: !!s.proof }));
  }
  const saveKey = useSaveKey();
  async function save() {
    setBusy(true);
    const r = await A.recordPayment({ teamId, playerId: s.player, direction: "out", method, amount, date, proof: method === "upi" ? s.proof?.path ?? null : null, saveKey: saveKey.now() });
    saveKey.after(r);
    setBusy(false);
    if (r.error) return setCheckError(r.error);
    setSaved({ title: "Pay-Back Recorded", line: `${formatRupees(parseRupees(amount) ?? 0)} to ${name(s.player)}` });
    setCheck(null);
    s.setProof(null);
    s.setPlayer("");
    setAmount("");
    success();
    void refreshTeam(teamId, "none");
  }
  return (
    <Card style={{ marginTop: 12, overflow: "hidden" }}>
      <Fold icon={<CalendarIcon size={20} color={open ? "#fff" : c.ink} />} title="Paid a Different Amount" hint="Or on another day" open={open} onToggle={() => setOpen((v) => !v)} testID="other-refund">
        <View style={{ gap: 12 }}>
          <Select label="Who did you pay back?" placeholder="Who did you pay back?" value={s.player} onChange={s.setPlayer} testID="refund-player"
            options={owed.map((x) => ({ value: x.player_id, label: `${whoLabel(x)}, team owes ${formatRupees(-x.net_paise)}` }))} />
          <Field label="Amount" value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" placeholder="₹" testID="refund-amount" />
          <HowPaid teamId={teamId} player={s.player} playerName={s.player ? name(s.player) : undefined} how={method} setHow={setMethod} s={s} prefix="refund" payBack />
          <DateField label="Date" value={date} onChange={setDate} />
          <ErrorText>{error}</ErrorText>
          <Button title="Record refund" disabled={s.uploading || (method === "upi" && !s.proof)} onPress={review} testID="refund-save" />
          <RecordCheck words={check} saving={busy} error={checkError} onYes={() => void save()} onBack={() => setCheck(null)}
            done={saved} onDoneClose={() => setSaved(null)} />
        </View>
      </Fold>
    </Card>
  );
}

/** The team's money disputes, step by step (website Disputes list, 27 Dec 2026). CricSplit decides; the captain fixes amounts with an adjustment. */
function Disputes({ disputes, matches }: { disputes: TeamDispute[]; matches: Map<string, ReportMatches> }) {
  return (
    <>
      <SectionTitle>Disputes</SectionTitle>
      <Hint style={{ marginTop: -8, marginBottom: 12 }}>Problems players reported to CricSplit</Hint>
      <View style={{ gap: 12 }} accessibilityLabel="Disputes">
        {disputes.map((x) => (
          <Card key={x.id} testID={`dispute-${x.id}`} style={{ padding: 18 }}>
            <ReportSteps who={x.reporter_name} dispute report={x} more={matches.get(x.id)} />
          </Card>
        ))}
      </View>
      <Hint style={{ marginTop: 12, textAlign: "center" }}>If an amount needs fixing, use an adjustment.</Hint>
    </>
  );
}

/** A screenshot belongs to one player (T2): picking someone else drops it. */
function usePlayerProof() {
  const [player, setPlayerRaw] = useState("");
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [uploading, setUploading] = useState(false);
  const setPlayer = (p: string) => {
    if (proof && p !== player) {
      void discardProof(proof.path).catch(() => {});
      setProof(null);
    }
    setPlayerRaw(p);
  };
  return { player, setPlayer, proof, setProof, uploading, setUploading };
}

/** Cash | UPI, and for UPI the optional screenshot for this player (T2). */
function HowPaid({ teamId, player, playerName, how, setHow, s, prefix, payBack = false, shared = null }: {
  teamId: string; player: string; playerName?: string; how: "cash" | "upi"; setHow: (h: "cash" | "upi") => void; s: ReturnType<typeof usePlayerProof>; prefix: string;
  /** Paying a player back: by UPI the screenshot is needed, and it goes to him on WhatsApp (11 Dec 2026). */
  payBack?: boolean;
  /** A screenshot shared from another app, in place of picking one. */
  shared?: Extract<Shared, { status: "picture" }> | null;
}) {
  const c = useColors();
  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel="How was it paid?" style={{ flexDirection: "row", gap: 4, borderRadius: 16, backgroundColor: c.wash, padding: 4 }}>
        {([{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }] as const).map((o) => {
          const on = how === o.id;
          return (
            <Press key={o.id} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`${prefix}-how-${o.id}`} onPress={() => setHow(o.id)}
              style={[{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
                on && { backgroundColor: c.card, shadowColor: "#0b0f14", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 }]}>
              <T style={{ color: on ? c.ink : c.muted, fontFamily: font.semibold, fontSize: 14 }}>{o.label}</T>
            </Press>
          );
        })}
      </View>
      {how === "upi" && (shared ? <SharedPicture shared={shared} /> : player ? (
        <View style={{ gap: 4 }}>
          <ProofPicker teamId={teamId} forPlayer={player} value={s.proof} onChange={(p) => s.setProof(p)} onUploading={s.setUploading}
            label={payBack ? "Add the UPI screenshot" : "Add payment screenshot (optional)"}
            hint={payBack ? undefined : "The screenshot the player sent you, if you have one."} />
          {payBack ? (
            <Hint testID="payback-screenshot-hint">
              {`${s.proof ? "" : "Needed for a UPI pay-back. "}It will also be sent to ${playerName?.split(" ")[0] || "the player"} on WhatsApp.`}
            </Hint>
          ) : null}
        </View>
      ) : (
        <Hint>{payBack ? "Pick the player first, then add the screenshot of the UPI payment you sent." : "Pick the player first to add their payment screenshot (optional)."}</Hint>
      ))}
    </>
  );
}

/**
 * "Record a payment" (RecordForms.tsx; owner, 29 Nov and 5 Dec 2026): Cash or UPI; for UPI an optional
 * screenshot and details line. "For which match?" narrows the players to those who still owe for it and
 * fills in what's left (money still clears the oldest unpaid match first). "Check before you record" first.
 */
function RecordPayment({ teamId, cashFrom, owing, dues, inReview, inReviewTotal }: {
  teamId: string; cashFrom: TeamPaymentsData["cashFrom"]; owing: Set<string>; dues: OpenDue[]; inReview: Map<string, number[]>;
  /** Money each player has In Review now (4aa). */
  inReviewTotal: Map<string, number>;
}) {
  // A screenshot a player sent him, shared from WhatsApp (0.7.0): attached already, and sent only when he records it.
  const now = useShared();
  const shared = now.status === "picture" ? now : null;
  const [forMatch, setForMatch] = useState("");
  const [amount, setAmount] = useState("");
  const [how, setHow] = useState<"cash" | "upi">(shared ? "upi" : "cash");
  const [details, setDetails] = useState(shared?.read?.utr ?? "");
  const [date, setDate] = useState(todayIST());
  const [check, setCheck] = useState<RecordCheckWords | null>(null);
  const [saved, setSaved] = useState<{ title: string; line: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [looking, setLooking] = useState(false);
  const s = usePlayerProof();
  const matches = openMatches(dues);
  const forRows = forMatch ? dues.filter((d) => d.match_id === forMatch) : [];
  const shown = forMatch ? cashFrom.filter((x) => forRows.some((d) => d.player_id === x.player_id)) : cashFrom;
  const name = (id: string) => cashFrom.find((x) => x.player_id === id)?.full_name ?? "the player";
  /** What he still has to pay, money In Review aside (the match's share when one is picked). */
  const owes = (id: string, match = forMatch) => dues.find((d) => d.match_id === match && d.player_id === id)?.left_paise
    ?? Math.max(0, (cashFrom.find((x) => x.player_id === id)?.net_paise ?? 0) - (inReviewTotal.get(id) ?? 0));
  const seen = shared && s.player ? startAmount(shared.read, owes(s.player)).seen : null;

  function pickPlayer(id: string) {
    s.setPlayer(id);
    setOk(false);
    if (shared) {
      const { paise } = startAmount(shared.read, owes(id));
      return setAmount(paise > 0 ? String(paise / 100) : "");
    }
    const due = forRows.find((d) => d.player_id === id);
    if (due) setAmount((due.left_paise / 100).toString());
  }
  function pickMatch(id: string) {
    setForMatch(id);
    setOk(false);
    if (id && s.player && !dues.some((d) => d.match_id === id && d.player_id === s.player)) { s.setPlayer(""); setAmount(""); }
    const due = dues.find((d) => d.match_id === id && d.player_id === s.player);
    if (due) setAmount(String((shared ? startAmount(shared.read, due.left_paise).paise : due.left_paise) / 100));
  }
  async function review() {
    if (looking) return;
    setError(null);
    setOk(false);
    const paise = parseRupees(amount);
    if (!s.player) return setError("Choose the player.");
    if (!paise || paise <= 0) return setError("Enter the amount.");
    setCheckError(null);
    // Was this payment used already? Asked before the box opens, so the warning is in it (2 Jan 2027). The shared picture goes up first.
    let used: string | null = null;
    if (how === "upi" && (shared || s.proof || /\d{12}/.test(details))) {
      setLooking(true);
      const up = shared ? await sendShared(teamId, s.player) : null;
      if (up && "error" in up) { setLooking(false); return setError(up.error); }
      used = doubtText(await A.recordDoubts(teamId, s.player, up?.path ?? s.proof?.path ?? null, details), { who: name(s.player), recording: true });
      setLooking(false);
    }
    const words = recordCheckText({
      direction: "in", amount: paise, who: name(s.player), upi: how === "upi", hasProof: !!s.proof || !!shared,
      inReview: inReview.get(s.player), dues: dues.filter((d) => d.player_id === s.player), forMatch,
    });
    setCheck({ ...words, warning: [used, words.warning].filter(Boolean).join(" ") || null });
  }
  const saveKey = useSaveKey();
  async function save() {
    setBusy(true);
    let proof = how === "upi" ? s.proof?.path ?? null : null;
    if (how === "upi" && shared) {
      const up = await sendShared(teamId, s.player);
      if ("error" in up) { setBusy(false); return setCheckError(up.error); }
      proof = up.path;
    }
    const r = await A.recordPayment({ teamId, playerId: s.player, direction: "in", method: how, amount, date,
      note: how === "upi" ? details : "", proof, saveKey: saveKey.now() });
    saveKey.after(r);
    setBusy(false);
    if (r.error) return setCheckError(r.error);
    // The form empties at once, so a second tap can't record the money twice (APP-ROUND 38).
    setSaved({ title: "Payment Recorded", line: `${formatRupees(parseRupees(amount) ?? 0)} from ${name(s.player)}` });
    setCheck(null);
    if (shared) finishShared(shared.id, how === "upi");
    s.setProof(null);
    s.setPlayer("");
    setAmount("");
    setDetails("");
    setOk(true);
    success();
    void refreshTeam(teamId, "none");
  }
  return (
    <Card style={{ padding: 16, gap: 12 }} testID="record-cash">
      {matches.length > 0 && (
        <Select label="For which match?" value={forMatch} onChange={pickMatch} testID="record-match"
          options={[{ value: "", label: "Any match (clears the oldest first)" }, ...matches.map((m) => ({ value: m.match_id, label: openMatchLabel(m) }))]} />
      )}
      <Select label="Who paid?" placeholder="Who paid?" value={s.player} onChange={pickPlayer} testID="cash-player"
        options={shown.map((x) => {
          const due = forRows.find((d) => d.player_id === x.player_id);
          return {
            value: x.player_id,
            label: due
              ? `${x.full_name}, owes ${formatRupees(due.left_paise)} for this match${due.review_paise ? `, ${formatRupees(due.review_paise)} In Review` : ""}`
              : `${whoLabel(x)}${!owing.has(x.player_id) ? ""
                // Part of it In Review (4aa): what's still to record, and what's waiting.
                : (inReviewTotal.get(x.player_id) ?? 0) > 0 && x.net_paise - (inReviewTotal.get(x.player_id) ?? 0) > 0
                  ? `, owes ${formatRupees(x.net_paise - (inReviewTotal.get(x.player_id) ?? 0))} more (${formatRupees(inReviewTotal.get(x.player_id) ?? 0)} In Review)`
                  : `, owes ${formatRupees(x.net_paise)}`}`,
          };
        })} />
      {forMatch ? <Hint style={{ marginTop: -4 }}>Only players who still owe for this match. Someone else? Pick “Any match”.</Hint> : null}
      <Field label="Amount" placeholderOnly placeholder="Amount, ₹" value={amount} onChangeText={(t) => { setAmount(t.replace(/[^0-9.]/g, "")); setOk(false); }} keyboardType="decimal-pad" testID="cash-amount" />
      {shared && s.player ? <ReadNote read={shared.read} seen={seen} paise={parseRupees(amount) ?? 0} /> : null}
      <HowPaid teamId={teamId} player={s.player} how={how} setHow={(h) => { setHow(h); setOk(false); }} s={s} prefix="record" shared={shared} />
      {how === "upi" && (
        <View style={{ gap: 4 }}>
          <Field label="UPI details (optional)" value={details} onChangeText={setDetails} maxLength={LIMITS.reason} autoComplete="off"
            placeholder="UTR or app, e.g. Google Pay 412345678901" testID="record-upi-details" />
          <Hint style={{ fontSize: 12 }}>{`${HINTS.text} Shown in History.`}</Hint>
        </View>
      )}
      <DateField label="Date received" value={date} onChange={setDate} />
      <ErrorText>{error}</ErrorText>
      {ok && <Note tone="green" role="status">Payment recorded.</Note>}
      <Button title="Record payment" busy={looking} busyTitle="Checking…" disabled={s.uploading} onPress={() => void review()} testID="cash-save" />
      <RecordCheck words={check} saving={busy} error={checkError} onYes={() => void save()} onBack={() => setCheck(null)}
        done={saved} onDoneClose={() => setSaved(null)} />
    </Card>
  );
}

/** History shows 10 payments at a time (4y), like the website's ShowMore. */
const HISTORY_STEP = 10;

function HistoryRow({ p, first, name, known, teamId, now, admin, canReverse, until, forText, photo }: {
  p: PaymentRow; first: boolean; name: string; known: boolean; teamId: string; now: number; admin: boolean; canReverse: boolean; until?: string; forText: string | null;
  photo: string | null;
}) {
  const c = useColors();
  const gone = p.status === "rejected";
  const after = () => refreshTeam(teamId);
  return (
    <View style={{ paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line, gap: 8 }} testID="history-item">
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, opacity: gone ? 0.6 : 1 }}>
        <Avatar name={name} src={photo} size={46} top />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", minWidth: 0 }}>
            <View style={{ flexShrink: 1 }}><PlayerName teamId={teamId} playerId={known ? p.player_id : null} name={name} style={{ fontFamily: font.semibold }} testID={`history-name-${p.id}`} /></View>
            {p.direction === "out" ? <T style={{ color: c.muted }}> (paid back)</T> : null}
          </View>
          <T style={{ color: c.muted, fontSize: 14 }}>
            {paymentMethodLabel(p)}, {paidWhen(p.paid_at)}{p.utr ? `, UTR ${p.utr}` : ""}{p.pay_ref ? `, ref ${p.pay_ref}` : ""}{recordedApp(p).note ? `. ${recordedApp(p).note}` : ""}{p.rejected_reason ? `. ${p.rejected_reason}` : ""}
          </T>
          {forText ? <T style={{ fontSize: 14, fontFamily: font.semibold }} testID="history-for">{forText}</T> : null}
          {proofStatus(p) === "kept" ? <ProofView paymentId={p.id} testID={`history-proof-${p.id}`} />
            : proofStatus(p) === "deleted" ? <T style={{ color: c.faint, fontSize: 12 }}>{PROOF_TEXT.deleted}</T> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 4 }}>
          <T style={{ fontFamily: font.medium, fontSize: 18, fontVariant: ["tabular-nums"], textDecorationLine: gone ? "line-through" : "none" }}>{p.direction === "out" ? "−" : ""}{formatRupees(p.amount_paise)}</T>
          {gone ? <Chip tone={p.method === "write_off" ? "green" : p.reject_kind === "withdrawn" ? undefined : "red"}>{p.method === "write_off" ? "Paid later" : p.reject_kind === "withdrawn" ? "Taken back" : p.not_received ? "Not received" : "Reversed"}</Chip>
            : p.method === "write_off" ? <Chip tone={p.write_off_kind === "forgive" ? "neutral" : "gold"}>{p.write_off_kind === "forgive" ? "Forgiven" : "Given up"}</Chip>
            : <Chip tone="green">Paid</Chip>}
        </View>
      </View>
      {/* Reverse only for the admin, or while "Captains can reverse payments" is on (4y). Undo below still works. */}
      {p.status === "confirmed" && p.method !== "write_off" && canReverse && (
        reversible(p, until, now, admin)
          ? <Reject paymentId={p.id} teamId={teamId} label="Reverse" small askWhy={!!p.claimed_by_player && p.direction === "in"} />
          : <T style={{ color: c.muted, fontSize: 12 }} testID="reverse-locked">{REVERSE_LOCKED_NOTE}</T>
      )}
      {p.status === "confirmed" && p.method === "write_off" && p.write_off_kind === "give_up" && p.direction === "in" && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <T style={{ color: c.muted, fontSize: 12 }}>Paid after all?</T>
          {(["upi", "cash"] as const).map((m) => (
            <ConfirmButton key={m} title={m === "upi" ? "Mark paid by UPI" : "Mark paid in cash"} confirmLabel="Mark paid" question="Any hold on the player is lifted."
              run={async () => { const r = await A.settleWriteOff(p.id, m); if (r.ok) await after(); return r; }} />
          ))}
        </View>
      )}
      {undoable(p, now) && p.method !== "write_off" && (
        <View>
          <ConfirmButton primary title={p.not_received ? "Undo: money did arrive" : "Undo reversal"} confirmLabel="Undo" question="Back to Paid at the original time?"
            run={async () => { const r = await A.restorePayment(p.id); if (r.ok) await after(); return r; }} />
        </View>
      )}
    </View>
  );
}
