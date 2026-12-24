import { useState } from "react";
import { type GestureResponderEvent, Modal, Pressable, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { TIPS, type TipContent, type TipKey } from "@shared/tips";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/**
 * A small ⓘ that opens a short answer right where the word appears (the website's Tip.tsx,
 * same words from shared/tips.ts). Tap it again or anywhere else to close.
 */
export function InfoTip({ id, label, current }: { id: TipKey; label: string; /** In a list of terms: the one that applies here. */ current?: string }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const boxW = Math.min(288, width - 32);

  // Just under the ⓘ that was tapped, slid sideways so the note stays on screen (16 px from each edge).
  function open(e: GestureResponderEvent) {
    const { pageX = 0, pageY = 0, locationX = 0, locationY = 0 } = e.nativeEvent ?? {};
    const x = pageX - locationX, y = pageY - locationY;
    setAt({ x: Math.min(Math.max(16, x - 12), width - 16 - boxW), y: y + 28 });
  }

  return (
    <>
      <Pressable onPress={(e) => (at ? setAt(null) : open(e))} hitSlop={8} accessibilityRole="button"
        accessibilityLabel={`What is ${label}?`} accessibilityState={{ expanded: !!at }} testID={`tip-${id}`}
        style={({ pressed }) => ({ marginLeft: 4, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: pressed || at ? c.wash : undefined })}>
        <Svg width={16} height={16} viewBox="0 0 16 16">
          <Circle cx={8} cy={8} r={6.6} fill="none" stroke={at ? c.ink : c.muted} strokeWidth={1.4} />
          <Path d="M8 7.2v3.9" stroke={at ? c.ink : c.muted} strokeWidth={1.5} strokeLinecap="round" />
          <Circle cx={8} cy={4.9} r={0.95} fill={at ? c.ink : c.muted} />
        </Svg>
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)} statusBarTranslucent>
        <Pressable style={{ flex: 1 }} onPress={() => setAt(null)} accessibilityLabel="Close">
          {at && (
            <View accessibilityRole="text" testID={`tip-note-${id}`} style={{ position: "absolute", left: at.x, top: at.y, width: boxW,
              borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 12,
              shadowColor: "#101828", shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
              <TipBody content={TIPS[id]} current={current} />
            </View>
          )}
        </Pressable>
      </Modal>
    </>
  );
}

/** A paragraph, or one "Term: meaning" per line with the closing note set apart. */
function TipBody({ content, current }: { content: TipContent; current?: string }) {
  const c = useColors();
  const text = { color: c.ink, fontFamily: font.regular, fontSize: 14, lineHeight: 19 } as const;
  if (typeof content === "string") return <Text style={text}>{content}</Text>;
  return (
    <View>
      {content.terms.map((t, i) => (
        <Text key={t.term} style={[text, i ? { marginTop: 6 } : null]}>
          <Text style={{ fontFamily: font.semibold }}>{t.term}:</Text> {t.text}{t.term === current ? <Text style={{ fontFamily: font.semibold, color: c.pitch }}> This match</Text> : null}
        </Text>
      ))}
      {content.note ? (
        <Text style={[text, { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.line, color: c.muted }]}>{content.note}</Text>
      ) : null}
    </View>
  );
}
