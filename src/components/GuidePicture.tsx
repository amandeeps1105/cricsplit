import type { CSSProperties } from "react";
import { guidePicture } from "@shared/guide";

/**
 * A Help picture that follows Day or Night (owner, 29 Dec 2026): the player's own choice in Profile, or the phone's
 * setting on Auto (`--display-day` / `--display-night` in globals.css). Both stand in the page and one is hidden;
 * `loading="lazy"` means the hidden one isn't downloaded.
 */
export function GuidePicture({ id, width, height, className = "" }: { id: string; width: number; height: number; className?: string }) {
  return (
    <>
      {([false, true] as const).map((night) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={night ? "night" : "day"} src={guidePicture(id, night)} alt="" loading="lazy" width={width} height={height}
          className={className} style={{ display: `var(--display-${night ? "night" : "day"})` } as CSSProperties} />
      ))}
    </>
  );
}
