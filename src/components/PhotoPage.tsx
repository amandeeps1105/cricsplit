import { Ground, GroundSheet } from "./Ground";
import { COLUMN, GroundHead, PHOTO_LABEL, PHOTO_LINE, PHOTO_TITLE } from "./GroundHead";
import { GroundPreload } from "./GroundPreload";
import { PageMain } from "./Steady";

/** The photos these screens use: how tall the picture is, and how much of it stays free under the heading. */
const PHOTOS = {
  coin: { height: 92.31, room: 85, space: [84, 153] },
  aerial: { height: 153.85, room: 108, space: [107, 141] },
  /** The same ground from above, cut shorter: for a longer form. */
  "aerial-short": { height: 153.85, room: 84, space: [83, 141] },
  /** Shorter still: Welcome, number check, email check, join link. */
  "aerial-low": { height: 153.85, room: 68, space: [66, 141] },
  stumps: { height: 110.26, room: 100, space: [100, 141] },
  rope: { height: 92.31, room: 72, space: [72, 141] },
} as const;

/**
 * Headings are written as they show ("Start a Team"). A form or a short page under a photo (New Match, Ask Who's Playing, Start a Team,
 * Welcome, Join Your Team, not found): back arrow if there is somewhere to go back to, a line, the heading, the rest. `grass` ends it on the grass.
 */
export function PhotoPage({ photo, back, start, label, line, title, actions, grass = false, children }: {
  photo: keyof typeof PHOTOS; back?: string; /** Another back arrow instead (one that goes to wherever he came from). */ start?: React.ReactNode; /** A short label, in capitals. */ label?: string; /** A name or a sentence, as written. */ line?: React.ReactNode; title: React.ReactNode; actions?: React.ReactNode; grass?: boolean; children: React.ReactNode;
}) {
  const p = PHOTOS[photo];
  const picture = photo === "aerial-short" || photo === "aerial-low" ? "aerial" : photo;
  return (
    <>
      <GroundPreload photo={picture} />
      <Ground photo={picture} height={p.height} room={p.room} className={photo === "rope" ? "ground-soft" : ""} top={
        <GroundHead back={back} start={start} bell={false} actions={actions} space={[...p.space]}>
          {(label || line) && <p className={`${label ? PHOTO_LABEL : PHOTO_LINE} pt-3.5`}>{label ?? line}</p>}
          <h1 className={`${PHOTO_TITLE} ${label || line ? "" : "pt-3.5"}`}>{title}</h1>
        </GroundHead>
      }>
        <GroundSheet grass={grass}>
          <PageMain className={`${COLUMN} ${grass ? "pb-14" : ""}`}>{children}</PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}
