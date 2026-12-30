import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, createElement, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";

/**
 * CricSplit "Under Lights" colours (owner, 23 to 29 Dec 2026), copied from the website's tokens (src/app/globals.css),
 * light (a ground by day) and dark (under floodlights). The app follows the phone unless the player picks Day or Night in
 * Profile (kept on this phone, like the website). Green only ever means paid, gold In Review, red a problem.
 */
export const light = {
  chalk: "#f3f5f7",
  ink: "#0b0f14",
  muted: "#4d5a69",
  faint: "#566374",
  line: "#e3e7ec",
  card: "#ffffff",
  wash: "#eef1f4",
  hover: "#d3dbe4",
  panel: "#0c1016",
  cta: "#0b0f14",
  ctaInk: "#ffffff",
  turf: "#e2f4eb",
  pitch: "#09754a",
  owe: "#b3261e",
  ball: "#c9392d",
  ballSoft: "#fdecea",
  bail: "#e2ae34",
  turfBright: "#1fa971",
  goldSoft: "#fff2d2",
  goldInk: "#875700",
  goldLine: "#f1dfa8",
  /** Ticket sides and opened headings: charcoal by day, steel at night. */
  accent1: "#3a4656",
  accent2: "#252e3b",
  /** Inside a text box; progress tracks and quiet round buttons. */
  field: "#ffffff",
  stub: "#e9edf1",
  card1: "#ffffff",
  card2: "#ffffff",
  cardEdge: "rgba(18,40,58,0.09)",
  /** The Verified seal. */
  seal: "#0a7a4d",
  glass: "rgba(255,255,255,0.34)",
  glassStrong: "rgba(255,255,255,0.74)",
  glassButton: "rgba(255,255,255,0.64)",
  glassBright: "rgba(255,255,255,0.74)",
  brightMuted: "#4d5a69",
  rim: "rgba(255,255,255,0.95)",
  shade: "rgba(24,40,58,0.22)",
  lens: "rgba(255,255,255,0.72)",
  /** The sliding tabs: a pressed-in blue-grey track with a white lens (owner, 24 Dec 2026). */
  tabs: "rgba(207,219,231,0.92)",
  tabsLens: "#ffffff",
  /** The same track without see-through, for the bottom bar that floats over the page (website --tabs-solid). */
  tabsSolid: "#cfdbe7",
  sheet1: "#eef3f7",
  sheet2: "#f3f5f7",
  sheet3: "#e6ebf0",
  sheetGlow: "#ffffff",
  foldOpen: "#eef1f4",
  /** Opened headings: black by day; at night the steel gradient (null). */
  foldBlack: "#0b0f14" as string | null,
  /** Team initials without a logo: black by day, steel at night. */
  logo1: "#0c1016",
  logo2: "#2f3b4d",
  ticketPaper: "#ffffff",
  ticketEdge: "rgba(18,40,58,0.34)",
  ticketSky: "#eef1f4",
  ticketTeam1: "#f3f5f7",
  ticketTeam2: "#d5dde6",
  ticketMark: "rgba(12,16,22,0.13)",
  /** Behind a photo while it loads, and above it where the words need more room. */
  phSky: "#aecbe4",
  /** Kept for screens not yet moved to the new look. */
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
  muted: "#a3adb9",
  faint: "#98a3b0",
  line: "#28313d",
  card: "#121821",
  wash: "#1a212b",
  hover: "#2a3442",
  panel: "#121924",
  cta: "#f2f4f7",
  ctaInk: "#0b0f14",
  turf: "#12261d",
  pitch: "#46d394",
  owe: "#ff8a80",
  ball: "#c9392d",
  ballSoft: "#2e1513",
  bail: "#e2ae34",
  turfBright: "#1fa971",
  goldSoft: "#2a2210",
  goldInk: "#f3c266",
  goldLine: "#4a3c17",
  accent1: "#3f4e64",
  accent2: "#2a3647",
  field: "#0a0e13",
  stub: "#28313d",
  card1: "#161d27",
  card2: "#10151c",
  cardEdge: "rgba(200,215,235,0.13)",
  seal: "#1f9a63",
  glass: "rgba(150,180,215,0.13)",
  glassStrong: "rgba(16,24,34,0.66)",
  glassButton: "rgba(14,22,32,0.46)",
  glassBright: "rgba(8,15,26,0.6)",
  brightMuted: "#e6edf5",
  rim: "rgba(255,255,255,0.42)",
  shade: "rgba(0,0,0,0.5)",
  lens: "rgba(255,255,255,0.17)",
  tabs: "rgba(16,24,34,0.66)",
  tabsLens: "rgba(255,255,255,0.17)",
  tabsSolid: "#161f2b",
  sheet1: "#0b1017",
  sheet2: "#06080b",
  sheet3: "#040608",
  sheetGlow: "rgba(150,175,205,0.07)",
  foldOpen: "#171d26",
  foldBlack: null,
  logo1: "#2f3c4f",
  logo2: "#55677f",
  ticketPaper: "#161d27",
  ticketEdge: "rgba(200,215,235,0.28)",
  ticketSky: "#10151c",
  ticketTeam1: "#161d27",
  ticketTeam2: "#2a3546",
  ticketMark: "rgba(210,225,245,0.13)",
  phSky: "#090f19",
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
