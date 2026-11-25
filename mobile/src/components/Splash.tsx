import { LinearGradient } from "expo-linear-gradient";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Image, Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { replayOnReturn, setSplashState } from "@/lib/splash";
import { font } from "@/theme/fonts";
import { GLOW, Seam } from "./pavilion";

/**
 * The launch frame (split ball, "CricSplit" below, centred as one group) and where its parts sit,
 * both made by scripts/app-splash-icon.mjs. Android shows the frame the instant the app opens
 * (app.config.ts, imageWidth = FRAME.frame); this draws the very same picture in the very same
 * place, so the two read as one screen, then carries on from it.
 */
const FRAME_PNG = require("../../assets/splash-icon.png");
const FRAME = require("../../assets/splash-frame.json") as {
  frame: number; ballBox: { x: number; y: number; size: number }; name: { x: number; y: number; w: number; h: number };
};
const BG = "#0c1016";

/** In ms. Always full pace (never sped up), then everything holds so it can be read. */
const T = { glow: 900, line: 300, lineFor: 420, words: 900, wordGap: 160, wordFor: 520, underline: 2300, underlineFor: 600, hold: 1500, outFor: 300 };
const END = T.underline + T.underlineFor + T.hold;   // about 4.4 s, then a 0.3 s fade

/**
 * The opening animation. From the launch frame: a faint line draws through the cut, the tagline
 * rises word by word, the colour underline sweeps under the name, everything holds, then the app
 * (loaded underneath meanwhile). Plays on every fresh start and after 10 minutes or more in the
 * background (lib/splash.ts). Tap anywhere to skip.
 */
export function Splash() {
  // (The browser preview of the app, mobile/preview, can switch it off to take its pictures.)
  const [run, setRun] = useState<{ key: number; cold: boolean } | null>(() => (previewSkips() ? null : { key: 0, cold: true }));
  const awayAt = useRef<number | null>(null);

  useEffect(() => {
    setSplashState(previewSkips() ? "done" : "playing");
    const sub = AppState.addEventListener("change", (s) => {
      const now = Date.now();
      if (s === "active") {
        if (replayOnReturn(awayAt.current, now)) {
          setSplashState("playing");
          setRun({ key: now, cold: false });
        }
        awayAt.current = null;
      } else if (awayAt.current === null) {
        awayAt.current = now;
      }
    });
    return () => sub.remove();
  }, []);

  const finish = useCallback(() => {
    setRun(null);
    setSplashState("done");
  }, []);

  if (!run) return null;
  return <Animation key={run.key} cold={run.cold} onDone={finish} />;
}

function previewSkips() {
  try {
    return Platform.OS === "web" && globalThis.localStorage?.getItem("cs-preview-no-splash") === "1";
  } catch {
    return false;
  }
}

function Animation({ cold, onDone }: { cold: boolean; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const v = useMemo(() => ({
    in: new Animated.Value(cold ? 1 : 0),
    glow: new Animated.Value(0),
    line: new Animated.Value(0),
    words: APP_INFO.tagline.split(" ").map(() => new Animated.Value(0)),
    underline: new Animated.Value(0),
    out: new Animated.Value(1),
  }), [cold]);
  const ended = useRef(false);

  const end = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    Animated.timing(v.out, { toValue: 0, duration: T.outFor, useNativeDriver: true }).start(() => onDone());
  }, [v, onDone]);

  useEffect(() => {
    // Nothing typed on the screen underneath while it plays: no keyboard over the animation.
    Keyboard.dismiss();
    let stop = () => {};
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) {
        // Everything in place, time to read it, then away.
        [v.in, v.glow, v.line, v.underline, ...v.words].forEach((a) => a.setValue(1));
        const h = setTimeout(end, 2500);
        stop = () => clearTimeout(h);
        return;
      }
      // Back from the background there was no launch frame, so the picture fades in first.
      const lead = cold ? 0 : 350;
      const at = (delay: number, value: Animated.Value, duration: number, easing: (n: number) => number) =>
        Animated.timing(value, { toValue: 1, delay: delay + lead, duration, easing, useNativeDriver: true });
      const anim = Animated.parallel([
        ...(cold ? [] : [Animated.timing(v.in, { toValue: 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true })]),
        at(0, v.glow, T.glow, Easing.out(Easing.quad)),
        at(T.line, v.line, T.lineFor, Easing.out(Easing.quad)),
        ...v.words.map((a, i) => at(T.words + i * T.wordGap, a, T.wordFor, Easing.bezier(0.2, 0.8, 0.2, 1))),
        at(T.underline, v.underline, T.underlineFor, Easing.bezier(0.6, 0, 0.2, 1)),
      ]);
      anim.start();
      const h = setTimeout(end, END + lead);
      stop = () => { anim.stop(); clearTimeout(h); };
    });
    return () => stop();
  }, [v, cold, end]);

  // The frame sits exactly where Android draws it: centred in the whole window.
  const S = FRAME.frame;
  const left = width / 2 - S / 2, top = height / 2 - S / 2;
  const lineLen = 300 * (FRAME.ballBox.size / 512);
  const ballCx = left + FRAME.ballBox.x + FRAME.ballBox.size / 2, ballCy = top + FRAME.ballBox.y + FRAME.ballBox.size / 2;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: BG, opacity: v.out, zIndex: 100 }]} testID="splash">
      <StatusBar style="light" />
      {/* The colour glow and the ball's seam in the corners (the website's .matchday) fade in. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.glow, overflow: "hidden" }]}>
        <Image source={GLOW} style={{ position: "absolute", width: 460, height: 460, right: -190, top: -200 }} />
        <View style={{ position: "absolute", right: 0, bottom: 0, transform: [{ scale: 1.1 }] }}><Seam /></View>
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={end} accessibilityLabel={`${APP_INFO.name}. ${APP_INFO.tagline} Tap to skip`}
        // Take Android's launch frame down once this has drawn the same picture over it.
        onLayout={() => { SplashScreen.hideAsync().catch(() => {}); }}>
        <Animated.View style={{ position: "absolute", left, top, width: S, height: S, opacity: v.in,
          transform: [{ scale: v.in.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
          <Image source={FRAME_PNG} style={{ width: S, height: S }} />
        </Animated.View>

        {/* The faint line along the cut, drawn from bottom-left to top-right. */}
        <View pointerEvents="none" style={{ position: "absolute", left: ballCx - lineLen / 2, top: ballCy - 0.75, width: lineLen, height: 1.5, transform: [{ rotate: "-45deg" }] }}>
          <Animated.View style={{ flex: 1, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.35)", transformOrigin: "left", transform: [{ scaleX: v.line }] }} />
        </View>

        {/* The colour underline under the name. */}
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: left + FRAME.name.x, top: top + FRAME.name.y + FRAME.name.h + 6,
          width: FRAME.name.w, height: 3, borderRadius: 2, overflow: "hidden", transformOrigin: "left", transform: [{ scaleX: v.underline }] }}>
          <LinearGradient colors={["#ff8fb8", "#ffc978", "#7febc4", "#8faeff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </Animated.View>

        {/* The tagline, word by word, under the name. */}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: top + FRAME.name.y + FRAME.name.h + 22,
          flexDirection: "row", flexWrap: "wrap", justifyContent: "center", paddingHorizontal: 24 }}>
          {APP_INFO.tagline.split(" ").map((w, i) => (
            <Animated.Text key={i} style={{ color: "rgba(255,255,255,0.85)", fontFamily: font.medium, fontSize: 15,
              opacity: v.words[i], transform: [{ translateY: v.words[i].interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
              {w}{" "}
            </Animated.Text>
          ))}
        </View>
      </Pressable>
    </Animated.View>
  );
}
