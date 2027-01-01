import { useState } from "react";
import { Image, View } from "react-native";
import { formatRupees } from "@shared/money/split";
import type { Receipt } from "@shared/receipt";
import { ProofModal } from "@/components/Proof";
import { Hint, SmallButton, T } from "@/components/pavilion";
import { Press } from "@/components/Press";
import { finishShared, type Shared } from "@/lib/shared-picture";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** The screenshot shared from another app: tap to see it full size, or remove it. Still only on this phone. */
export function SharedPicture({ shared }: { shared: Extract<Shared, { status: "picture" }> }) {
  const c = useColors();
  const [full, setFull] = useState(false);
  return (
    <View style={{ gap: 8 }} testID="shared-picture">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.wash, padding: 10 }}>
        <Press onPress={() => setFull(true)} accessibilityRole="button" accessibilityLabel="Open the screenshot" testID="shared-open">
          <Image source={{ uri: shared.uri }} style={{ width: 60, height: 84, borderRadius: 8, backgroundColor: c.card }} />
        </Press>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 15 }}>Your Shared Screenshot</T>
          <Hint>Tap it to see it bigger.</Hint>
        </View>
        <View style={{ justifyContent: "center" }}><SmallButton title="Remove" danger onPress={() => finishShared(shared.id)} testID="shared-remove" /></View>
      </View>
      {shared.more > 0 ? (
        <Hint testID="shared-more">{`One at a time: this is the first of the ${shared.more + 1} pictures you shared. Share the others one by one after this.`}</Hint>
      ) : null}
      <ProofModal uri={full ? shared.uri : null} onClose={() => setFull(false)} />
    </View>
  );
}

/** What was filled in from the picture, and a word when the amount isn't the one in the box. */
export function ReadNote({ read, seen, paise }: { read: Receipt | null; seen: number | null; paise: number }) {
  const c = useColors();
  if (seen !== null && paise !== seen) {
    return <T accessibilityRole="alert" testID="read-differs" style={{ color: c.goldInk, fontSize: 14, lineHeight: 20 }}>{`The picture seems to show ${formatRupees(seen)}. Please check the amount.`}</T>;
  }
  if (seen === null) {
    // "₹500" is often read as "7500", so the amount is left alone unless it's sure (shared/receipt.ts).
    return <Hint testID="read-note">{`We couldn't read the amount, so this is what's owed. Please check it.${read?.utr ? " The UTR is from your picture." : ""}`}</Hint>;
  }
  return <Hint testID="read-note">Filled in from your picture, on your phone. Please check it.</Hint>;
}
