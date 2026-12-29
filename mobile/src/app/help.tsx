import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { CAPTAIN_GUIDE, FAQS, PLAYER_GUIDE, guidePicture, type GuideTopic } from "@shared/guide";
import { HeaderBell } from "@/components/HeaderBell";
import { Card, Hint, PavilionScreen, T } from "@/components/pavilion";
import { Fold, GlassTabs, GroundHead, PhotoTitle, useFoldGroup } from "@/components/ground";
import { CONFIG } from "@/lib/config";
import { emailSupport, openSite } from "@/lib/links";
import { useColors } from "@/theme/colors";

type Section = "players" | "captains" | "faqs";

/** Help (website src/app/help/page.tsx, Under Lights): How It Works, with Players / Captains / FAQs as tabs and each topic opening in place. */
export default function Help() {
  const c = useColors();
  // /help?q=paid-back opens that answer (the website's /help#paid-back).
  const { q } = useLocalSearchParams<{ q?: string }>();
  const asked = FAQS.find((f) => f.id && f.id === q);
  const [tab, setTab] = useState<Section>(asked ? "faqs" : "players");
  const folds = useFoldGroup<string>(asked?.q ?? null);
  const fold = (key: string, title: string, content: React.ReactNode, i: number) => (
    <View key={key} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
      <Fold title={title} open={folds.isOpen(key)} onToggle={() => folds.toggle(key)} testID={`help-${key}`}>
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 }}>{content}</View>
      </Fold>
    </View>
  );
  const topics = (list: GuideTopic[]) => (
    <Card style={{ overflow: "hidden" }}>
      {list.map((t, i) => fold(t.id, t.title, (
        <>
          <View style={{ gap: 8 }}>
            {t.steps.map((step, k) => (
              <View key={k} style={{ flexDirection: "row", gap: 8 }}>
                <T style={{ width: 20, textAlign: "right", color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{k + 1}.</T>
                <T style={{ flex: 1, color: c.muted, fontSize: 15 }}>{step}</T>
              </View>
            ))}
          </View>
          {/* Taken automatically from the test copy with made-up players (the website's public/guide); loads only once opened. */}
          <Image source={{ uri: CONFIG.site + guidePicture(t.id, c.dark) }} accessibilityIgnoresInvertColors resizeMode="contain"
            style={{ marginTop: 16, alignSelf: "center", width: "100%", maxWidth: 304, aspectRatio: 380 / 300, borderRadius: 16, borderWidth: 1, borderColor: c.line }} />
        </>
      ), i))}
    </Card>
  );
  return (
    <PavilionScreen tabBar="profile" testID="help-screen" skyHeight={0}>
      <GroundHead back backTo="/profile" bell={<HeaderBell />} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}><PhotoTitle>How It Works</PhotoTitle></View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <GlassTabs value={tab} onChange={setTab} style={{ marginBottom: 16 }}
          items={[{ id: "players", label: "Players" }, { id: "captains", label: "Captains" }, { id: "faqs", label: "FAQs" }]} />
        {tab === "players" ? topics(PLAYER_GUIDE) : tab === "captains" ? topics(CAPTAIN_GUIDE) : (
          <Card style={{ overflow: "hidden" }}>
            {FAQS.map((f, i) => fold(f.q, f.q, (
              <>
                <T style={{ color: c.muted, fontSize: 15, lineHeight: 22 }}>{f.a}</T>
                {f.picture && (
                  <Image source={{ uri: CONFIG.site + guidePicture(f.picture, c.dark) }} accessibilityIgnoresInvertColors resizeMode="contain"
                    style={{ marginTop: 16, alignSelf: "center", width: "100%", maxWidth: 480, aspectRatio: 760 / 500 }} />
                )}
              </>
            ), i))}
          </Card>
        )}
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
      </View>
    </PavilionScreen>
  );
}
