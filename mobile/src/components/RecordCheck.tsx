import { Modal, View } from "react-native";
import type { recordCheckText } from "@shared/record";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CheckIcon } from "./icons";
import { Button, ErrorText, ModalBackdrop, T } from "./pavilion";

export type RecordCheckWords = ReturnType<typeof recordCheckText>;

/**
 * "Check before you record" (section T2, the website's recordCheck): a recorded payment is approved at
 * once, so it's written out before it saves. Stays up showing Saving… until saved, so a second tap
 * can't land on the screen behind it.
 */
export function RecordCheck({ words, saving, error, onYes, onBack, done, onDoneClose }: {
  words: RecordCheckWords | null; saving: boolean; error?: string | null; onYes: () => void; onBack: () => void;
  /** Saved (APP-ROUND 38, the website's done box): a green tick with what was recorded; a tap anywhere closes it. */
  done?: { title: string; line: string } | null; onDoneClose?: () => void;
}) {
  const c = useColors();
  if (done) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onDoneClose} statusBarTranslucent>
        <ModalBackdrop padding={20} closeLabel="Close" onClose={() => onDoneClose?.()}>
          <View accessibilityRole="alert" testID="done-box" style={{ borderRadius: 32, backgroundColor: c.card, padding: 24, paddingBottom: 32, alignItems: "center" }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.pitch, alignItems: "center", justifyContent: "center" }}>
              <CheckIcon size={34} color={c.card} strokeWidth={2.6} />
            </View>
            <T style={{ marginTop: 14, fontFamily: font.bold, fontSize: 20, textAlign: "center" }}>{done.title}</T>
            <T style={{ marginTop: 4, color: c.muted, fontSize: 15, textAlign: "center", fontVariant: ["tabular-nums"] }}>{done.line}</T>
          </View>
        </ModalBackdrop>
      </Modal>
    );
  }
  return (
    <Modal visible={!!words} transparent animationType="fade" onRequestClose={() => { if (!saving) onBack(); }} statusBarTranslucent>
      <ModalBackdrop padding={20} closeLabel="Go back" onClose={() => { if (!saving) onBack(); }}>
        {words && (
          <View accessibilityViewIsModal accessibilityRole="alert" testID="record-check"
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
          </View>
        )}
      </ModalBackdrop>
    </Modal>
  );
}
