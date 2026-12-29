import {
  Urbanist_200ExtraLight,
  Urbanist_300Light,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
} from "@expo-google-fonts/urbanist";

/**
 * The website's type (src/app/fonts.ts): Urbanist for text and numbers, IBM Plex
 * Mono for the small receipt-style labels, and a tiny font for the ₹ sign
 * (Urbanist has none). Loaded once at start, behind the splash screen.
 */
export const FONT_FILES = {
  Urbanist_200ExtraLight,
  Urbanist_300Light,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
  PlexMono_500: require("../../assets/fonts/IBMPlexMono-Medium.ttf"),
  Rupee: require("../../assets/fonts/Rupee.ttf"),
};

export const font = {
  /** The big amounts on a photo (website weight 250). */
  thin: "Urbanist_200ExtraLight",
  light: "Urbanist_300Light",
  regular: "Urbanist_400Regular",
  medium: "Urbanist_500Medium",
  semibold: "Urbanist_600SemiBold",
  bold: "Urbanist_700Bold",
  heavy: "Urbanist_800ExtraBold",
  mono: "PlexMono_500",
  rupee: "Rupee",
} as const;
