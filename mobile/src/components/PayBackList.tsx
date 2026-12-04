import { useState } from "react";
import { Alert, View } from "react-native";
import { todayIST } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { recordPayment } from "@/lib/actions";
import type { OwedPlayer } from "@/lib/data";
import { refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Avatar, Card, SmallButton, T } from "./pavilion";
import { PayByQr } from "./PayByQr";

/**
 * One card per player the team owes (PayBackList.tsx): pay them by scanning the QR (when we're
 * allowed their real UPI ID, i.e. we hold the money), then record it in one tap.
 */
export function PayBackList({ teamId, teamName, owed, upi, holdingHint }: {
  teamId: string; teamName: string; owed: OwedPlayer[]; upi: Record<string, string | null>; holdingHint: boolean;
}) {
  return <View style={{ gap: 10 }}>{owed.map((d) => <Item key={d.player_id} d={d} upiId={upi[d.player_id] ?? null} teamId={teamId} teamName={teamName} holdingHint={holdingHint} />)}</View>;
}

function Item({ d, upiId, teamId, teamName, holdingHint }: { d: OwedPlayer; upiId: string | null; teamId: string; teamName: string; holdingHint: boolean }) {
  const c = useColors();
  const [busy, setBusy] = useState<"upi" | "cash" | null>(null);
  async function mark(method: "upi" | "cash") {
    setBusy(method);
    const r = await recordPayment({ teamId, playerId: d.player_id, direction: "out", method, amount: (d.owed_paise / 100).toFixed(2), date: todayIST() });
    setBusy(null);
    if (r.error) return Alert.alert("Couldn't do that", r.error);
    Alert.alert("Recorded", `${formatRupees(d.owed_paise)} paid back.`);
    void refreshTeam(teamId, "none");
  }
  return (
    <Card style={{ padding: 16 }} testID={`payback-${d.player_id}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={d.full_name} src={d.avatar_url} size={38} />
        <View style={{ flex: 1 }}>
          <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{d.full_name}</T>
          <T style={{ color: c.muted, fontSize: 12 }}>Team owes them</T>
        </View>
        <T style={{ fontFamily: font.bold, fontSize: 20, color: c.pitch }}>{formatRupees(d.owed_paise)}</T>
      </View>
      <View style={{ marginTop: 12, paddingLeft: 50, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {upiId && (
          <PayByQr compactLabel={`1. Pay ${formatRupees(d.owed_paise)} by UPI`} payTo={d.full_name.split(" ")[0]}
            payment={{ upiId, payeeName: d.full_name, amountPaise: d.owed_paise, note: `CricSplit ${teamName} refund` }} />
        )}
        <SmallButton title={`${upiId ? "2. " : ""}Mark paid by UPI`} busy={busy === "upi"} disabled={!!busy} onPress={() => void mark("upi")} testID="payback-upi" />
        <SmallButton title="Paid in cash" busy={busy === "cash"} disabled={!!busy} onPress={() => void mark("cash")} testID="payback-cash" />
      </View>
      {!upiId && holdingHint && (
        <T style={{ marginTop: 8, paddingLeft: 50, color: c.muted, fontSize: 12 }}>
          {d.full_name.split(" ")[0]} hasn't added a UPI ID, so pay them directly, then mark it here.
        </T>
      )}
    </Card>
  );
}
