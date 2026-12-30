import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { TIPS, type TipContent, type TipKey } from "@shared/tips";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { type Anchor, anchorOf, Popover } from "./Popover";

/**
 * A small ⓘ that opens a short answer right where the word appears (the website's Tip.tsx,
 * same words from shared/tips.ts), below or above it, wherever all of it fits (`Popover`). Tap anywhere to close.
 */
export function InfoTip({ id, label, current }: { id: TipKey; label: string; /** In a list of terms: the one that applies here. */ current?: string }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [at, setAt] = useState<Anchor | null>(null);

  return (
    <>
      <Pressable onPress={(e) => setAt(at ? null : anchorOf(e, 24))} hitSlop={8} accessibilityRole="button"
        accessibilityLabel={`What is ${label}?`} accessibilityState={{ expanded: !!at }} testID={`tip-${id}`}
        style={({ pressed }) => ({ marginLeft: 4, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: pressed || at ? c.wash : undefined })}>
        <Svg width={16} height={16} viewBox="0 0 16 16">
          <Circle cx={8} cy={8} r={6.6} fill="none" stroke={at ? c.ink : c.muted} strokeWidth={1.4} />
          <Path d="M8 7.2v3.9" stroke={at ? c.ink : c.muted} strokeWidth={1.5} strokeLinecap="round" />
          <Circle cx={8} cy={4.9} r={0.95} fill={at ? c.ink : c.muted} />
        </Svg>
      </Pressable>
      <Popover at={at} onClose={() => setAt(null)} width={Math.min(288, width - 32)} role="text" testID={`tip-note-${id}`}>
        <View style={{ padding: 12 }}><TipBody content={TIPS[id]} current={current} /></View>
      </Popover>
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
