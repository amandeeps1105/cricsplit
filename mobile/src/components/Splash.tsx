import { LinearGradient } from "expo-linear-gradient";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { APP_INFO } from "@shared/app";
import { decideAtLaunch, noteFullPlayed, noteSeen, planSplash, setSplashState } from "@/lib/splash";
import { font } from "@/theme/fonts";
import { GLOW, Seam } from "./pavilion";

// The mark (src/config/brand.mjs), on its 512 grid: the two halves joined, and their seam stitches.
const R = 150, C = 256, D = R / Math.SQRT2;
const HALF_A = `M${C + D} ${C - D}A${R} ${R} 0 0 0 ${C - D} ${C + D}Z`;
const HALF_B = `M${C - D} ${C + D}A${R} ${R} 0 0 0 ${C + D} ${C - D}Z`;
const seam = (sign: number) => { const o = (sign * 36) / Math.SQRT2, k = D * 0.62; return `M${C - k + o} ${C + k + o}L${C + k + o} ${C - k + o}`; };

/** Same size as the website's splash and the Android launch screen's picture (app.config.ts imageWidth). */
const SIZE = 132;
const UNIT = SIZE / 512;
const BG = "#0c1016";

/** The website's timings (src/app/globals.css .splash-*), in ms. Repeat opens run them faster. */
const T = { pop: 520, split: 420, splitFor: 520, line: 760, lineFor: 380, letters: 1250, letterGap: 85, letterFor: 560,
  words: 2500, wordGap: 160, wordFor: 520, underline: 3600, underlineFor: 600, out: 4600, outFor: 400 };
const REPEAT = 0.56;   // about 2.8 s instead of 5 s

const springy = Easing.bezier(0.2, 1.3, 0.4, 1);

/**
 * The opening animation, as on the website: the ball splits along its cut, a faint line
 * draws in, "CricSplit" rises letter by letter, then the tagline. Android's launch screen shows
 * the whole ball in the same place first, so the two read as one splash. Plays on the first
 * open and after 10 minutes or more away (lib/splash.ts); tap anywhere to skip. The app loads
 * underneath meanwhile.
 */
export function Splash() {
  const [run, setRun] = useState<{ key: number; full: boolean; cold: boolean } | null>(null);
  const awayAt = useRef<number | null>(null);

  // At launch: play, or let the launch screen go straight to the app.
  useEffect(() => {
    let live = true;
    decideAtLaunch().then((plan) => {
      if (!live) return;
      if (plan.play) {
        setSplashState("playing");
        setRun({ key: Date.now(), full: plan.full, cold: true });
      } else {
        setSplashState("done");
      }
    });
    return () => { live = false; };
  }, []);

  // Back from the background after 10 minutes or more: play again (no launch screen first, so it pops in).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      const now = Date.now();
      if (s === "active") {
        const plan = planSplash(awayAt.current, true, now);
        if (awayAt.current !== null && plan.play) {
          setSplashState("playing");
          setRun({ key: now, full: false, cold: false });
        }
        awayAt.current = null;
      } else if (awayAt.current === null) {
        awayAt.current = now;
        noteSeen(now);
      }
    });
    return () => sub.remove();
  }, []);

  const finish = useCallback(() => {
    setRun(null);
    setSplashState("done");
  }, []);

  if (!run) return null;
  return <Animation key={run.key} full={run.full} cold={run.cold} onDone={finish} />;
}

function Animation({ full, cold, onDone }: { full: boolean; cold: boolean; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const v = useMemo(() => ({
    pop: new Animated.Value(cold ? 1 : 0),
    split: new Animated.Value(0),
    line: new Animated.Value(0),
    letters: [...APP_INFO.name].map(() => new Animated.Value(0)),
    words: APP_INFO.tagline.split(" ").map(() => new Animated.Value(0)),
    underline: new Animated.Value(0),
    out: new Animated.Value(1),
    glow: new Animated.Value(0),
  }), [cold]);
  const ended = useRef(false);

  const end = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    Animated.timing(v.out, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => onDone());
  }, [v, onDone]);

  useEffect(() => {
    let stop = () => {};
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (full) noteFullPlayed();
      const k = full ? 1 : REPEAT;
      const t = (ms: number) => Math.round(ms * k);
      if (reduce) {
        // Everything in place, a short look, then away.
        [v.pop, v.split, v.line, v.underline, v.glow, ...v.letters, ...v.words].forEach((a) => a.setValue(1));
        const h = setTimeout(end, 1500);
        stop = () => clearTimeout(h);
        return;
      }
      const at = (delay: number, value: Animated.Value, duration: number, easing = springy) =>
        Animated.timing(value, { toValue: 1, delay, duration, easing, useNativeDriver: true });
      // A cold start already showed the whole ball (the launch screen), so it splits sooner.
      const shift = cold ? -t(T.split) + 150 : 0;
      const anim = Animated.parallel([
        // The colour glow and the ball's seam in the corners (the website's .matchday) fade in.
        at(0, v.glow, t(900), Easing.out(Easing.quad)),
        ...(cold ? [] : [at(0, v.pop, t(T.pop), Easing.bezier(0.2, 1.4, 0.4, 1))]),
        at(t(T.split) + shift, v.split, t(T.splitFor), Easing.bezier(0.3, 1.3, 0.5, 1)),
        at(t(T.line) + shift, v.line, t(T.lineFor), Easing.out(Easing.quad)),
        ...v.letters.map((a, i) => at(t(T.letters + i * T.letterGap) + shift, a, t(T.letterFor))),
        ...v.words.map((a, i) => at(t(T.words + i * T.wordGap) + shift, a, t(T.wordFor), Easing.bezier(0.2, 0.8, 0.2, 1))),
        at(t(T.underline) + shift, v.underline, t(T.underlineFor), Easing.bezier(0.6, 0, 0.2, 1)),
      ]);
      anim.start();
      const h = setTimeout(end, t(T.out) + shift);
      stop = () => { anim.stop(); clearTimeout(h); };
    });
    return () => stop();
  }, [v, full, cold, end]);

  const cx = width / 2, cy = height / 2;
  const nudge = 16 * UNIT;   // how far each half moves (16 on the 512 grid, as the website)
  const lineLen = 300 * UNIT;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: BG, opacity: v.out, zIndex: 100 }]} testID="splash">
      <StatusBar style="light" />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.glow, overflow: "hidden" }]}>
        <Image source={GLOW} style={{ position: "absolute", width: 460, height: 460, right: -190, top: -200 }} />
        <View style={{ position: "absolute", right: 0, bottom: 0, transform: [{ scale: 1.1 }] }}><Seam /></View>
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={end} accessibilityLabel={`${APP_INFO.name}. Tap to skip`}
        // Take Android's launch screen down once this has drawn the same picture over it.
        onLayout={() => { SplashScreen.hideAsync().catch(() => {}); }}>
        <Animated.View style={{ position: "absolute", left: cx - SIZE / 2, top: cy - SIZE / 2, width: SIZE, height: SIZE,
          opacity: v.pop, transform: [{ scale: v.pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
          {[HALF_A, HALF_B].map((d, i) => (
            <Animated.View key={d} style={[StyleSheet.absoluteFill, { transform: [
              { translateX: v.split.interpolate({ inputRange: [0, 1], outputRange: [0, i ? nudge : -nudge] }) },
              { translateY: v.split.interpolate({ inputRange: [0, 1], outputRange: [0, i ? nudge : -nudge] }) },
            ] }]}>
              <Svg width={SIZE} height={SIZE} viewBox="0 0 512 512">
                <Path d={d} fill="#fff" />
                <Path d={seam(i ? 1 : -1)} stroke={BG} strokeOpacity={0.38} strokeWidth={10} strokeLinecap="round" strokeDasharray="2 20" fill="none" />
              </Svg>
            </Animated.View>
          ))}
          {/* The faint line along the cut, drawn from bottom-left to top-right. */}
          <View style={{ position: "absolute", left: SIZE / 2 - lineLen / 2, top: SIZE / 2 - 0.75, width: lineLen, height: 1.5, transform: [{ rotate: "-45deg" }] }}>
            <Animated.View style={{ flex: 1, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.35)", transformOrigin: "left", transform: [{ scaleX: v.line }] }} />
          </View>
        </Animated.View>

        <View style={{ position: "absolute", left: 0, right: 0, top: cy + SIZE / 2 + 20, alignItems: "center" }}>
          <View>
            <View style={{ flexDirection: "row" }} accessible accessibilityLabel={APP_INFO.name}>
              {[...APP_INFO.name].map((ch, i) => (
                <Animated.Text key={i} style={{ color: "#fff", fontFamily: font.semibold, fontSize: 38, lineHeight: 42, letterSpacing: -0.8,
                  opacity: v.letters[i],
                  transform: [
                    { translateY: v.letters[i].interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
                    { rotate: v.letters[i].interpolate({ inputRange: [0, 1], outputRange: ["8deg", "0deg"] }) },
                  ] }}>{ch}</Animated.Text>
              ))}
            </View>
            <Animated.View style={{ position: "absolute", left: 0, right: 0, bottom: -8, height: 3, borderRadius: 2, overflow: "hidden",
              transformOrigin: "left", transform: [{ scaleX: v.underline }] }}>
              <LinearGradient colors={["#ff8fb8", "#ffc978", "#7febc4", "#8faeff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
            </Animated.View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", marginTop: 16, paddingHorizontal: 24 }}
            accessible accessibilityLabel={APP_INFO.tagline}>
            {APP_INFO.tagline.split(" ").map((w, i) => (
              <Animated.Text key={i} style={{ color: "rgba(255,255,255,0.85)", fontFamily: font.medium, fontSize: 15,
                opacity: v.words[i], transform: [{ translateY: v.words[i].interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
                {w}{" "}
              </Animated.Text>
            ))}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}
