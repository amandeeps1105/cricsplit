import { useState } from "react";
import { Alert, Pressable } from "react-native";
import { formatRupees } from "@shared/money/split";
import { takeBackPayment } from "@/lib/actions";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { T } from "./pavilion";

/**
 * "Take it back" (4ac; website src/components/TakeBack.tsx): under the player's own payment while it's In Review.
 * Asks first; it leaves In Review with no late mark and the captain is told. He can send it again.
 * The database checks it's his, still In Review, and the limit (2 per team in 7 days, 4ad).
 */
export function TakeBack({ paymentId, amountPaise, onDone }: { paymentId: string; amountPaise: number; onDone: () => Promise<unknown> }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const ask = () => Alert.alert("Take it back", `Take back this ${formatRupees(amountPaise)} payment? It leaves In Review and your captain is told. If you've paid, send it again with the right details.`, [
    { text: "Cancel", style: "cancel" },
    { text: "Take it back", style: "destructive", onPress: async () => {
      setBusy(true);
      const r = await takeBackPayment(paymentId);
      if (r.error) {
        setBusy(false);
        return Alert.alert("Couldn't do that", r.error);
      }
      await onDone();
      setBusy(false);
      Alert.alert("Taken back", "You can send it again.");
    } },
  ]);
  return (
    <Pressable onPress={ask} disabled={busy} accessibilityRole="button" accessibilityState={{ busy }} hitSlop={8} testID={`take-back-${paymentId}`}
      style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 4, opacity: pressed || busy ? 0.6 : 1 })}>
      <T style={{ color: c.owe, fontFamily: font.semibold, fontSize: 12, textDecorationLine: "underline" }}>{busy ? "Taking it back…" : "Take it back"}</T>
    </Pressable>
  );
}
