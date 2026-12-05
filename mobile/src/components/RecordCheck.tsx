import { Modal, Pressable, View } from "react-native";
import type { recordCheckText } from "@shared/record";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Button, ErrorText, T } from "./pavilion";

export type RecordCheckWords = ReturnType<typeof recordCheckText>;

/**
 * "Check before you record" (section T2, the website's recordCheck): a recorded payment is approved at
 * once, so it's written out before it saves. Stays up showing Saving… until saved, so a second tap
 * can't land on the screen behind it.
 */
export function RecordCheck({ words, saving, error, onYes, onBack }: {
  words: RecordCheckWords | null; saving: boolean; error?: string | null; onYes: () => void; onBack: () => void;
}) {
  const c = useColors();
  return (
    <Modal visible={!!words} transparent animationType="fade" onRequestClose={() => { if (!saving) onBack(); }} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(11,15,20,0.5)", justifyContent: "center", padding: 20 }}
        onPress={() => { if (!saving) onBack(); }} accessibilityLabel="Go back">
        {words && (
          <Pressable onPress={() => {}} accessibilityRole="alert" testID="record-check"
            style={{ borderRadius: 24, backgroundColor: c.card, padding: 20, gap: 12 }}>
            <T style={{ fontFamily: font.semibold, fontSize: 19 }}>{words.title}</T>
            <T style={{ fontSize: 15, lineHeight: 22 }} testID="record-check-summary">{words.summary}</T>
            {words.countsFor ? <T style={{ fontSize: 14, lineHeight: 20 }} testID="counts-for">{words.countsFor}</T> : null}
            <T style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>{words.question}</T>
            {words.warning ? (
              <View style={{ borderRadius: 14, backgroundColor: c.goldSoft, paddingHorizontal: 12, paddingVertical: 10 }} testID="record-check-warning">
                <T style={{ color: c.goldInk, fontSize: 14, lineHeight: 20 }}>{words.warning}</T>
              </View>
            ) : null}
            <ErrorText>{error}</ErrorText>
            <Button title={words.yes} busyTitle="Saving…" busy={saving} onPress={onYes} testID="record-check-yes" />
            <Button title="Go back" variant="ghost" disabled={saving} onPress={onBack} testID="record-check-back" />
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}
