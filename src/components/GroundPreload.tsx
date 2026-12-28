import aerialDay from "@/assets/under-lights/aerial-day.webp";
import aerialNight from "@/assets/under-lights/aerial-night.webp";
import bailsDay from "@/assets/under-lights/bails-day.webp";
import bailsNight from "@/assets/under-lights/bails-night.webp";
import coinDay from "@/assets/under-lights/coin-day.webp";
import coinNight from "@/assets/under-lights/coin-night.webp";
import creaseDay from "@/assets/under-lights/crease-day.webp";
import creaseNight from "@/assets/under-lights/crease-night.webp";
import ropeDay from "@/assets/under-lights/rope-day.webp";
import ropeNight from "@/assets/under-lights/rope-night.webp";
import stadiumDay from "@/assets/under-lights/stadium-day.webp";
import stadiumNight from "@/assets/under-lights/stadium-night.webp";
import stumpsDay from "@/assets/under-lights/stumps-day.webp";
import stumpsNight from "@/assets/under-lights/stumps-night.webp";

const PHOTOS = {
  aerial: [aerialDay.src, aerialNight.src], rope: [ropeDay.src, ropeNight.src],
  stadium: [stadiumDay.src, stadiumNight.src], stumps: [stumpsDay.src, stumpsNight.src],
  bails: [bailsDay.src, bailsNight.src], coin: [coinDay.src, coinNight.src], crease: [creaseDay.src, creaseNight.src],
};

/**
 * Asks for the top photo together with the page's styles, instead of after them (about 0.2 s sooner on 4G). It goes by the
 * phone's own light/dark setting: a script that knew his choice in Profile would have to wait for the styles too. Someone
 * who picked the other look there downloads one extra photo (about 50 KB), once. Put it before <Ground>.
 *
 * In a hidden box on purpose: React moves the links to <head>, and without it Next takes them for the top of the new page and
 * leaves the screen scrolled where the last one was (28 Dec 2026).
 */
export function GroundPreload({ photo }: { photo: keyof typeof PHOTOS }) {
  const [day, night] = PHOTOS[photo];
  return (
    <div hidden>
      <link rel="preload" as="image" href={day} media="not (prefers-color-scheme: dark)" fetchPriority="high" />
      <link rel="preload" as="image" href={night} media="(prefers-color-scheme: dark)" fetchPriority="high" />
    </div>
  );
}
