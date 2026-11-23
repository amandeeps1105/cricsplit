import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, createElement, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";

/**
 * CricSplit "Pavilion" colours, copied from the website's tokens (src/app/globals.css),
 * light and dark. The app follows the phone unless the player picks Light or Dark in
 * Profile (kept on this phone, like the website).
 */
export const light = {
  chalk: "#f3f5f7",
  ink: "#0b0f14",
  muted: "#5b6573",
  faint: "#7a8492",
  line: "#e3e7ec",
  card: "#ffffff",
  wash: "#eef1f4",
  panel: "#0c1016",
  cta: "#0b0f14",
  ctaInk: "#ffffff",
  turf: "#e2f4eb",
  pitch: "#0a7a4d",
  owe: "#c2352a",
  ball: "#c9392d",
  ballSoft: "#fdecea",
  bail: "#e2ae34",
  goldSoft: "#fff2d2",
  goldInk: "#875700",
  goldLine: "#f1dfa8",
  sky1: "#c7dcea",
  obs1: "#0c1016",
  obs2: "#1a2230",
  av: [["#e9e1f8", "#3b2d66"], ["#dcf0e6", "#0f5137"], ["#fce5d6", "#7a3a12"], ["#dce8f8", "#1f3a66"]] as [string, string][],
  dark: false,
};

export type Palette = typeof light;

export const dark: Palette = {
  chalk: "#06080b",
  ink: "#f2f4f7",
  muted: "#8f99a6",
  faint: "#78828f",
  line: "#1e252f",
  card: "#10151c",
  wash: "#171d26",
  panel: "#121924",
  cta: "#f2f4f7",
  ctaInk: "#0b0f14",
  turf: "#12261d",
  pitch: "#46d394",
  owe: "#ff7d72",
  ball: "#c9392d",
  ballSoft: "#2e1513",
  bail: "#e2ae34",
  goldSoft: "#2a2210",
  goldInk: "#f3c266",
  goldLine: "#4a3c17",
  sky1: "#0d1a30",
  obs1: "#121924",
  obs2: "#222c3c",
  av: [["#2b2542", "#d9cdfa"], ["#1b382b", "#a8ebc8"], ["#3e281b", "#f7c9a8"], ["#1c2b43", "#b8cff2"]],
  dark: true,
};

/** Inside the obsidian card every colour is the light-on-dark set (globals.css `.obs`). */
export const obs: Palette = {
  ...dark,
  ink: "#ffffff",
  muted: "#b4bac3",
  faint: "#8f97a2",
  line: "#2a313c",
  card: "#1a212c",
  wash: "#232b37",
  turf: "#173326",
  pitch: "#6fe3ae",
  owe: "#ff9b90",
  ballSoft: "#3b1e1c",
  goldSoft: "#3a3016",
  goldInk: "#f6cf7f",
  goldLine: "#5c4b1c",
  cta: "#ffffff",
  ctaInk: "#0b0f14",
};

/** The Beta strip's colours (same in light and dark, as on the website). */
export const BETA_STRIP = { background: "#e2ae34", text: "#2e2003" };

/** Form letters, as on the website's GradeBadge. */
export const GRADE_COLORS: Record<string, { bg: string; fg: string }> = {
  "A+": { bg: "#e2ae34", fg: "#2e2003" },
  A: { bg: "#0a7a4d", fg: "#ffffff" },
  B: { bg: "#1f8a7e", fg: "#ffffff" },
  C: { bg: "#b86e0a", fg: "#ffffff" },
  D: { bg: "#c9531c", fg: "#ffffff" },
  E: { bg: "#c2352a", fg: "#ffffff" },
};

export type ThemeMode = "auto" | "light" | "dark";
const KEY = "cs-theme";

const ThemeCtx = createContext<{ mode: ThemeMode; setMode: (m: ThemeMode) => void; palette: Palette | null }>({
  mode: "auto", setMode: () => {}, palette: null,
});
/** Inside the obsidian card, children read the card's own colours. */
const OverrideCtx = createContext<Palette | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("auto");
  const system = useColorScheme();
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v === "light" || v === "dark") setModeState(v); }).catch(() => {});
  }, []);
  const setMode = (m: ThemeMode) => {
    setModeState(m);
    void (m === "auto" ? AsyncStorage.removeItem(KEY) : AsyncStorage.setItem(KEY, m)).catch(() => {});
  };
  const isDark = mode === "dark" || (mode === "auto" && system === "dark");
  return createElement(ThemeCtx.Provider, { value: { mode, setMode, palette: isDark ? dark : light } }, children);
}

export function OnObsidian({ children }: { children: React.ReactNode }) {
  return createElement(OverrideCtx.Provider, { value: obs }, children);
}

export function useTheme() {
  return useContext(ThemeCtx);
}

export function useColors(): Palette {
  const override = useContext(OverrideCtx);
  const { palette } = useContext(ThemeCtx);
  const system = useColorScheme();
  return override ?? palette ?? (system === "dark" ? dark : light);
}
