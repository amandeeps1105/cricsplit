import { Pressable, Text, TextInput, View } from "react-native";
import { cleanUtr, PAY_OPTIONS } from "@shared/upi";
import { InfoTip } from "@/components/InfoTip";
import { Hint } from "@/components/pavilion";
import { tick } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** "How did you pay?": one choice, nothing picked to start with. `noCash`: with a screenshot it was a UPI app. */
export function HowPills({ how, setHow, noCash = false }: { how: string; setHow: (v: string) => void; noCash?: boolean }) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="How did you pay?" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: noCash ? "flex-start" : "space-between", columnGap: noCash ? "1.5%" : undefined, rowGap: 8 }}>
      {PAY_OPTIONS.filter((o) => !noCash || o.value !== "cash").map((o) => {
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
  );
}

/** The 12-digit UTR. */
export function UtrField({ utr, setUtr, optional }: { utr: string; setUtr: (v: string) => void; optional: boolean }) {
  const c = useColors();
  const label = `UPI reference (UTR)${optional ? ", optional" : ""}`;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 15 }}>{label}</Text>
        <InfoTip id="utr" label="the UTR" />
      </View>
      <TextInput value={utr} onChangeText={(t) => setUtr(cleanUtr(t))} keyboardType="number-pad" placeholder="12-digit number" placeholderTextColor={c.muted + "b3"}
        accessibilityLabel={label} testID="utr"
        style={{ minHeight: 54, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, borderRadius: 18, paddingHorizontal: 16, fontSize: 17, letterSpacing: 1.5, color: c.ink }} />
      <Hint>{utr.length > 0 && utr.length < 12 ? `${utr.length} of 12 digits` : "It's in the payment's details in your UPI app."}</Hint>
    </View>
  );
}
