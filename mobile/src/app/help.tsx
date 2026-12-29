import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Image, Pressable, ScrollView, Text, View, type LayoutChangeEvent } from "react-native";
import { APP_INFO } from "@shared/app";
import { CAPTAIN_GUIDE, FAQS, PLAYER_GUIDE, guidePicture, type GuideTopic } from "@shared/guide";
import { ChevronDownIcon } from "@/components/icons";
import { HeaderBell } from "@/components/HeaderBell";
import { BAR_H, Body, Card, CompactHeader, Hint, PavilionScreen, SmallButton, T } from "@/components/pavilion";
import { CONFIG } from "@/lib/config";
import { emailSupport, openSite } from "@/lib/links";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

type Section = "players" | "captains" | "faqs";

/** Help (src/app/help/page.tsx): the same guide and questions as the website (shared/guide.ts), on one page. */
export default function Help() {
  const c = useColors();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState<Record<Section, number>>({ players: 0, captains: 0, faqs: 0 });
  const mark = (k: Section) => (e: LayoutChangeEvent) => { const y = e.nativeEvent.layout.y; setAt((v) => (v[k] === y ? v : { ...v, [k]: y })); };
  const jump = (k: Section) => scroll.current?.scrollTo({ y: Math.max(0, at[k] - BAR_H - 12), animated: true });
  const h2 = (t: string) => <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 21, letterSpacing: -0.6, marginTop: 28, marginBottom: 12 }}>{t}</Text>;
  return (
    <PavilionScreen tabBar="profile" testID="help-screen" skyHeight={200} scrollRef={scroll} bar={<CompactHeader title="Help" right={<HeaderBell />} />}>
      <Body>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 31, lineHeight: 34, letterSpacing: -0.9, marginTop: 8 }}>How CricSplit works</Text>
        <View accessibilityLabel="Help sections" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
          <SmallButton title="For players" onPress={() => jump("players")} />
          <SmallButton title="For captains & treasurers" onPress={() => jump("captains")} />
          <SmallButton title="FAQs" onPress={() => jump("faqs")} />
        </View>
        <View onLayout={mark("players")}>{h2("For players")}</View>
        <Topics topics={PLAYER_GUIDE} />
        <View onLayout={mark("captains")}>{h2("For captains & treasurers")}</View>
        <Topics topics={CAPTAIN_GUIDE} />
        <View onLayout={mark("faqs")}>{h2("Questions and answers")}</View>
        <Faqs />
        <Pressable onPress={emailSupport} accessibilityRole="link" style={{ marginTop: 20, alignItems: "center" }}>
          <Hint style={{ textAlign: "center" }}>Still stuck? Email <Text style={{ textDecorationLine: "underline" }}>{APP_INFO.supportEmail}</Text></Hint>
        </Pressable>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 16, rowGap: 4, marginTop: 8 }}>
          {[["Terms of Service", "/terms"], ["Privacy notice", "/privacy"], ["Open-source licences", "/licences"]].map(([t, path]) => (
            <Pressable key={path} onPress={() => (path === "/licences" ? openSite(path) : router.push(`/legal${path}`))} accessibilityRole="link" hitSlop={6}>
              <Hint style={{ textDecorationLine: "underline", textTransform: "capitalize" }}>{t}</Hint>
            </Pressable>
          ))}
        </View>
      </Body>
    </PavilionScreen>
  );
}

function Topics({ topics }: { topics: GuideTopic[] }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      {topics.map((t) => (
        <Card key={t.id} style={{ overflow: "hidden" }}>
          <View style={{ borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.wash, paddingHorizontal: 16, paddingTop: 16, alignItems: "center" }}>
            {/* Taken automatically from the test copy with made-up players (the website's public/guide). */}
            <Image source={{ uri: CONFIG.site + guidePicture(t.id, c.dark) }} accessibilityIgnoresInvertColors resizeMode="contain"
              style={{ width: "100%", maxWidth: 304, aspectRatio: 380 / 300, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderWidth: 1, borderBottomWidth: 0, borderColor: c.line }} />
          </View>
          <View style={{ padding: 16, gap: 8 }}>
            <T style={{ fontFamily: font.semibold, fontSize: 18 }}>{t.title}</T>
            {t.steps.map((step, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: c.turf, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                  <Text style={{ color: c.pitch, fontFamily: font.bold, fontSize: 12 }}>{i + 1}</Text>
                </View>
                <T style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{step}</T>
              </View>
            ))}
          </View>
        </Card>
      ))}
    </View>
  );
}

function Faqs() {
  const c = useColors();
  // /help?q=paid-back opens that answer (the website's /help#paid-back).
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [open, setOpen] = useState<string | null>(() => FAQS.find((f) => f.id && f.id === q)?.q ?? null);
  return (
    <Card>
      {FAQS.map((f, i) => {
        const on = open === f.q;
        return (
          <View key={f.q} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <Pressable onPress={() => setOpen(on ? null : f.q)} accessibilityRole="button" accessibilityState={{ expanded: on }}
              style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
              <T style={{ flex: 1, fontFamily: font.semibold }}>{f.q}</T>
              <View style={{ marginTop: 3, transform: [{ rotate: on ? "180deg" : "0deg" }] }}><ChevronDownIcon size={16} color={c.muted} /></View>
            </Pressable>
            {on && <T style={{ paddingHorizontal: 16, paddingBottom: 16, color: c.muted, fontSize: 14, lineHeight: 21 }}>{f.a}</T>}
            {on && f.picture && (
              <Image source={{ uri: CONFIG.site + guidePicture(f.picture, c.dark) }} accessibilityIgnoresInvertColors resizeMode="contain"
                style={{ marginHorizontal: 16, marginBottom: 16, aspectRatio: 1.45 }} />
            )}
          </View>
        );
      })}
    </Card>
  );
}
