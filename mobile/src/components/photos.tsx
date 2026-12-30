import { Image, useWindowDimensions, View } from "react-native";
import { type Palette, useColors } from "@/theme/colors";

/** The ground's photos and the grass every screen ends on. On its own, so both `pavilion` and `ground` can use it. */

export type GroundPhoto = "stadium" | "aerial" | "stumps" | "crease" | "bails" | "coin" | "rope";

const PHOTOS: Record<GroundPhoto | "edge", { day: number; night: number }> = {
  stadium: { day: require("../../assets/ul/stadium-day.webp"), night: require("../../assets/ul/stadium-night.webp") },
  aerial: { day: require("../../assets/ul/aerial-day.webp"), night: require("../../assets/ul/aerial-night.webp") },
  stumps: { day: require("../../assets/ul/stumps-day.webp"), night: require("../../assets/ul/stumps-night.webp") },
  crease: { day: require("../../assets/ul/crease-day.webp"), night: require("../../assets/ul/crease-night.webp") },
  bails: { day: require("../../assets/ul/bails-day.webp"), night: require("../../assets/ul/bails-night.webp") },
  coin: { day: require("../../assets/ul/coin-day.webp"), night: require("../../assets/ul/coin-night.webp") },
  rope: { day: require("../../assets/ul/rope-day.webp"), night: require("../../assets/ul/rope-night.webp") },
  edge: { day: require("../../assets/ul/edge-day.webp"), night: require("../../assets/ul/edge-night.webp") },
};
export const BALL_PHOTO = require("../../assets/ul/ball.webp");
export const photoOf = (p: GroundPhoto | "edge", c: Palette) => (c.dark ? PHOTOS[p].night : PHOTOS[p].day);

/** 1% of the screen's width, up to a large phone's (website `--u`): photos stop growing there. */
export function useU() {
  const { width } = useWindowDimensions();
  return Math.min(width / 100, 4.7);
}

/** Mown grass and the boundary rope at the end of a screen; no text ever stands on it. */
export function Grass() {
  const c = useColors();
  const u = useU();
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: u * 79.5 }} testID="grass">
      {/* The fade at the top is in the picture (scripts/app-grass.mjs). */}
      <Image source={photoOf("edge", c)} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
    </View>
  );
}
/** Room left under the last line, so no words stand on the grass: % of the screen's width. */
export const GRASS_ROOM = 70;
