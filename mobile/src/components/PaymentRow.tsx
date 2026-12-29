import { View } from "react-native";
import { formatRupees } from "@shared/money/split";
import { paymentStatus } from "@shared/payments";
import { NotReceivedIcon, PaidIcon, ReceiptIcon, ReviewIcon } from "@/components/icons";
import { Chip, T } from "@/components/pavilion";
import { MyProof } from "@/components/Proof";
import { ReportLink } from "@/components/ReportLink";
import { TakeBack } from "@/components/TakeBack";
import type { PaymentRow as Payment } from "@shared/payments";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/**
 * One of a player's own payments (website `PaymentRow`, Pay and Payments): its sign (tick, clock, cross), what it was, the amount and
 * its status, and what he can still do with it (see or change the screenshot, take it back, report a problem).
 */
export function PaymentRow({ p, teamId, title, under, paidFor, line, first, onChanged }: {
  p: Payment; teamId: string; title: React.ReactNode; under?: string | null; paidFor?: string | null;
  /** The small line: how and when. */
  line: string; first: boolean; onChanged: () => Promise<unknown>;
}) {
  const c = useColors();
  const status = paymentStatus(p);
  const inReview = p.status === "claimed" && !!p.claimed_by_player;
  const signColor = p.status === "confirmed" ? c.pitch : p.not_received ? c.owe : p.status === "claimed" ? c.goldInk : c.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 18, paddingVertical: 16, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}
      testID={`payment-${p.id}`}>
      <View style={{ marginTop: 2 }} accessibilityElementsHidden>
        {p.status === "claimed" ? <ReviewIcon size={24} color={signColor} /> : p.status === "confirmed" ? <PaidIcon size={24} color={signColor} />
          : p.not_received ? <NotReceivedIcon size={24} color={signColor} /> : <ReceiptIcon size={24} color={signColor} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontFamily: font.semibold }}>{title}</T>
        {under ? <T style={{ color: c.muted, fontSize: 13, fontFamily: font.medium }}>{under}</T> : null}
        <T style={{ marginTop: 2, color: c.muted, fontSize: 13 }}>{line}</T>
        {paidFor ? <T style={{ marginTop: 2, color: c.muted, fontSize: 13 }} testID="paid-for">{paidFor}</T> : null}
        <MyProof p={p} teamId={teamId} onChanged={() => void onChanged()} />
        {inReview && p.direction === "in" && <TakeBack paymentId={p.id} amountPaise={p.amount_paise} onDone={onChanged} />}
        {p.direction === "in" && p.method !== "write_off" && <ReportLink payment={p.id} size={13} />}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <T style={{ fontSize: 17, fontFamily: font.semibold, fontVariant: ["tabular-nums"] }}>{formatRupees(p.amount_paise)}</T>
        <Chip tone={status.tone}>{status.label}</Chip>
      </View>
    </View>
  );
}
