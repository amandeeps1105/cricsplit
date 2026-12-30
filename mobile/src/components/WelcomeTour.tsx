import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import { guidePicture } from "@shared/guide";
import { CONFIG } from "@/lib/config";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { ModalBackdrop, Sky, T } from "./pavilion";
import { Press } from "./Press";

/** Saved on this phone once the slides are done or skipped (the website keeps its own, `cs-tour-done`). */
export const TOUR_KEY = "cs-tour-done";
/** The website's three slides (src/components/WelcomeTour.tsx), same words and pictures. */
export const SLIDES = [
  { img: "player-owe", title: "This is what you owe", text: "Each team shows what you owe in total, and your share for every match." },
  { img: "player-pay", title: "Tap Pay, save the QR code", text: "In any UPI app tap Scan, then the gallery icon, and pick it. The amount fills in by itself." },
  { img: "player-utr", title: "Then tell the captain", text: "Then add the screenshot and submit. The captain approves it." },
];

/** Three quick slides for a new player (joined in the last 14 days), shown once on this phone. */
export function WelcomeTour({ joinedAt }: { joinedAt: string | null }) {
  const c = useColors();
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    if (!joinedAt || Date.now() - new Date(joinedAt).getTime() >= 14 * 24 * 3600 * 1000) return;
    let live = true;
    AsyncStorage.getItem(TOUR_KEY).then((v) => { if (live && !v) setStep(0); }).catch(() => {});
    return () => { live = false; };
  }, [joinedAt]);
  const done = () => { setStep(null); void AsyncStorage.setItem(TOUR_KEY, "1").catch(() => {}); };
  if (step === null) return null;
  const s = SLIDES[step];
  const last = step === SLIDES.length - 1;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={done}>
      <ModalBackdrop padding={12}>
        <View accessibilityViewIsModal testID="welcome-tour" style={{ marginTop: "auto", borderRadius: 28, overflow: "hidden", backgroundColor: c.card }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 20, overflow: "hidden" }}>
            <Sky height={260} />
            <Image source={{ uri: CONFIG.site + guidePicture(s.img, c.dark) }} accessibilityIgnoresInvertColors resizeMode="cover"
              style={{ alignSelf: "center", width: "100%", maxWidth: 300, height: 220, borderTopLeftRadius: 12, borderTopRightRadius: 12,
                borderWidth: 1, borderBottomWidth: 0, borderColor: c.line, backgroundColor: c.wash }} />
          </View>
          <View style={{ padding: 20 }}>
            <T style={{ color: c.muted, fontSize: 12, fontFamily: font.semibold }}>{`${step + 1} of ${SLIDES.length}`}</T>
            <Text accessibilityRole="header" style={{ marginTop: 4, color: c.ink, fontFamily: font.semibold, fontSize: 20 }}>{s.title}</Text>
            <T style={{ marginTop: 6, color: c.muted, fontSize: 14, lineHeight: 20 }}>{s.text}</T>
            <View style={{ marginTop: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              {last ? <View /> : (
                <Press onPress={done} accessibilityRole="button" testID="tour-skip" hitSlop={6} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}>
                  <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Skip</Text>
                </Press>
              )}
              <Pressable onPress={() => (last ? done() : setStep(step + 1))} accessibilityRole="button" testID="tour-next"
                style={({ pressed }) => ({ minHeight: 44, borderRadius: 999, backgroundColor: c.cta, paddingHorizontal: 20, justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
                <Text style={{ color: c.ctaInk, fontFamily: font.semibold, fontSize: 14 }}>{last ? "Got it" : "Next"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ModalBackdrop>
    </Modal>
  );
}
