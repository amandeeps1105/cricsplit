import aerialDay from "@/assets/under-lights/aerial-day.webp";
import aerialNight from "@/assets/under-lights/aerial-night.webp";
import stadiumDay from "@/assets/under-lights/stadium-day.webp";
import stadiumNight from "@/assets/under-lights/stadium-night.webp";

const PHOTOS = { aerial: [aerialDay.src, aerialNight.src], stadium: [stadiumDay.src, stadiumNight.src] };

/**
 * Asks for the top photo together with the page's styles, instead of after them (about 0.2 s sooner on 4G). It goes by the
 * phone's own light/dark setting: a script that knew his choice in Profile would have to wait for the styles too. Someone
 * who picked the other look there downloads one extra photo (about 50 KB), once. Put it before <Ground>.
 */
export function GroundPreload({ photo }: { photo: keyof typeof PHOTOS }) {
  const [day, night] = PHOTOS[photo];
  return (
    <>
      <link rel="preload" as="image" href={day} media="not (prefers-color-scheme: dark)" fetchPriority="high" />
      <link rel="preload" as="image" href={night} media="(prefers-color-scheme: dark)" fetchPriority="high" />
    </>
  );
}
