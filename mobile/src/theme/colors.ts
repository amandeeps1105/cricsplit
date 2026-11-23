import { useColorScheme } from "react-native";

/**
 * CricSplit colours, copied from the website's tokens (src/app/globals.css),
 * light and dark. The app follows the phone's light/dark setting.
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
  ballSoft: "#fdecea",
  goldSoft: "#fff2d2",
  goldInk: "#875700",
  goldLine: "#f1dfa8",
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
  ballSoft: "#2e1513",
  goldSoft: "#2a2210",
  goldInk: "#f3c266",
  goldLine: "#4a3c17",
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

export function useColors(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}
