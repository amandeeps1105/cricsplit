import { useState } from "react";
import { Alert, View } from "react-native";
import { todayIST } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { useSaveKey } from "@/lib/save-key";
import { recordPayment } from "@/lib/actions";
import type { OwedPlayer } from "@/lib/data";
import { refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Avatar, Card, SmallButton, T } from "./pavilion";
import { PayByQr } from "./PayByQr";
import { ProofPicker } from "./Proof";
import { RecordCheck, type RecordCheckWords } from "./RecordCheck";
import type { PickedProof } from "@/lib/proof";
import { recordCheckText } from "@shared/record";
import { ownPocketQuestion, payBackReady, payBackWaitText } from "@shared/payback";
import { Press } from "./Press";

/**
 * One card per player the team owes (PayBackList.tsx): pay them by scanning the QR (when we're
 * allowed their real UPI ID, i.e. we hold the money), then record it in one tap.
 */
export function PayBackList({ teamId, teamName, owed, upi, holdingHint, holdingPaise }: {
  teamId: string;
  teamName: string;
  owed: OwedPlayer[];
  /** Real UPI IDs by player id, only for the person holding the money. */
  upi: Record<string, string | null>;
  holdingHint: boolean;
  /** Team money the collector (or a former holder) has now: Pay back waits until it covers the player (11 Dec 2026). */
  holdingPaise: number;
}) {
  return (
    <View style={{ gap: 10 }}>
      {owed.map((d) => <Item key={d.player_id} d={d} upiId={upi[d.player_id] ?? null} teamId={teamId} teamName={teamName}
        holdingHint={holdingHint} holdingPaise={holdingPaise} />)}
    </View>
  );
}

function Head({ d }: { d: OwedPlayer }) {
  const c = useColors();
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={d.full_name} src={d.avatar_url} size={38} top />
        <View style={{ flex: 1 }}>
          <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{d.full_name}</T>
          <T style={{ color: c.muted, fontSize: 12 }}>Team owes them</T>
        </View>
        <T style={{ fontFamily: font.bold, fontSize: 20, color: c.pitch }}>{formatRupees(d.owed_paise)}</T>
      </View>
      {d.for_text ? <T style={{ marginTop: 8, paddingLeft: 50, fontFamily: font.semibold, fontSize: 12 }} testID="payback-for">{d.for_text}</T> : null}
    </>
  );
}

/**
 * One card per player the team owes (PayBackList.tsx on the website). It waits until the team money in hand covers
 * him, unless the collector pays from his own pocket (11 Dec 2026). By UPI, the screenshot of the payment is needed:
 * it goes to the player on WhatsApp. "Check before you record" first.
 */
function Item({ d, upiId, teamId, teamName, holdingHint, holdingPaise }: {
  d: OwedPlayer; upiId: string | null; teamId: string; teamName: string; holdingHint: boolean; holdingPaise: number;
}) {
  const c = useColors();
  const first = d.full_name.split(" ")[0];
  const { ready, held } = payBackReady(holdingPaise, d.owed_paise);
  const [early, setEarly] = useState(false);
  const [asking, setAsking] = useState(false);
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [uploading, setUploading] = useState(false);
  const [method, setMethod] = useState<"upi" | "cash">("upi");
  const [check, setCheck] = useState<RecordCheckWords | null>(null);
  const [busy, setBusy] = useState(false);
  const saveKey = useSaveKey();
  const [error, setError] = useState<string | null>(null);

  if (!ready && !early) {
    return (
      <Card style={{ padding: 16 }} testID="payback-waiting">
        <Head d={d} />
        <View style={{ marginTop: 12, paddingLeft: 50, gap: 6 }}>
          <View style={{ alignSelf: "flex-start" }}><SmallButton title="Pay back" disabled onPress={() => {}} testID="payback-disabled" /></View>
          <T style={{ color: c.muted, fontSize: 12 }}>{payBackWaitText(held, d.owed_paise)}</T>
          {asking ? (
            <View accessibilityLabel="Pay from your own pocket" style={{ borderRadius: 16, backgroundColor: c.wash, padding: 12, gap: 8 }}>
              <T style={{ fontSize: 14 }}>{ownPocketQuestion(first, d.owed_paise)}</T>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <SmallButton primary title="Yes, pay now" onPress={() => setEarly(true)} testID="own-pocket-yes" />
                <SmallButton title="Cancel" onPress={() => setAsking(false)} />
              </View>
            </View>
          ) : (
            <Press onPress={() => setAsking(true)} accessibilityRole="button" hitSlop={6} testID="own-pocket" style={{ minHeight: 32, justifyContent: "center" }}>
              <T style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14, textDecorationLine: "underline" }}>Pay from my own pocket</T>
            </Press>
          )}
        </View>
      </Card>
    );
  }

  function review(m: "upi" | "cash") {
    setMethod(m);
    setError(null);
    setCheck(recordCheckText({ direction: "out", amount: d.owed_paise, who: d.full_name, upi: m === "upi", hasProof: m === "upi" && !!proof, forText: d.for_text }));
  }
  async function mark() {
    setBusy(true);
    const r = await recordPayment({ teamId, playerId: d.player_id, direction: "out", method, amount: (d.owed_paise / 100).toFixed(2), date: todayIST(),
      proof: method === "upi" ? proof?.path ?? null : null, saveKey: saveKey.now() });
    saveKey.after(r);
    setBusy(false);
    if (r.error) return setError(r.error);
    setCheck(null);
    setProof(null);
    Alert.alert("Recorded", `${formatRupees(d.owed_paise)} paid back.`);
    void refreshTeam(teamId, "none");
  }
  return (
    <Card style={{ padding: 16 }} testID={`payback-${d.player_id}`}>
      <Head d={d} />
      <View style={{ marginTop: 12, paddingLeft: 50, gap: 4 }}>
        <ProofPicker teamId={teamId} forPlayer={d.player_id} value={proof} onChange={setProof} onUploading={setUploading} compact label="Add UPI screenshot" />
        <T style={{ color: c.muted, fontSize: 12 }} testID="payback-screenshot-hint">
          {`${proof ? "" : "Needed to mark it paid by UPI. "}It will also be sent to ${first} on WhatsApp.`}
        </T>
      </View>
      <View style={{ marginTop: 8, paddingLeft: 50, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {upiId && (
          <PayByQr compactLabel={`1. Pay ${formatRupees(d.owed_paise)} by UPI`} payTo={first}
            payment={{ upiId, payeeName: d.full_name, amountPaise: d.owed_paise, note: `CricSplit ${teamName} refund` }} />
        )}
        <SmallButton title={`${upiId ? "2. " : ""}Mark paid by UPI`} disabled={uploading || busy || !proof} onPress={() => review("upi")} testID="payback-upi" />
        <SmallButton title="Paid in cash" disabled={busy} onPress={() => review("cash")} testID="payback-cash" />
      </View>
      {!upiId && holdingHint && (
        <T style={{ marginTop: 8, paddingLeft: 50, color: c.muted, fontSize: 12 }}>
          {first} hasn't added a UPI ID, so pay them directly, then mark it here.
        </T>
      )}
      <RecordCheck words={check} saving={busy} error={error} onYes={() => void mark()} onBack={() => setCheck(null)} />
    </Card>
  );
}
