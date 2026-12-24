import { Ground, GroundSheet } from "./Ground";
import { COLUMN, GroundHead, PHOTO_LINE, PHOTO_TITLE } from "./GroundHead";
import { GroundPreload } from "./GroundPreload";
import { PageMain } from "./Steady";

/** The photos these screens use: how tall the picture is, and how much of it stays free under the heading. */
const PHOTOS = {
  coin: { height: 92.31, room: 85, space: [84, 153] },
  aerial: { height: 153.85, room: 108, space: [107, 141] },
  /** The same ground from above, cut shorter: for a longer form. */
  "aerial-short": { height: 153.85, room: 84, space: [83, 141] },
} as const;

/** Headings are written as they show ("Start a Team"). A captain's form under a photo (New Match, Ask Who's Playing, Start a Team): back arrow, a line, the heading, the form. */
export function PhotoPage({ photo, back, line, title, actions, children }: {
  photo: keyof typeof PHOTOS; back: string; line?: React.ReactNode; title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode;
}) {
  const p = PHOTOS[photo];
  const picture = photo === "coin" ? "coin" : "aerial";
  return (
    <>
      <GroundPreload photo={picture} />
      <Ground photo={picture} height={p.height} room={p.room} top={
        <GroundHead back={back} bell={false} actions={actions} space={[...p.space]}>
          {line && <p className={`${PHOTO_LINE} pt-3.5`}>{line}</p>}
          <h1 className={`${PHOTO_TITLE} ${line ? "" : "pt-3.5"}`}>{title}</h1>
        </GroundHead>
      }>
        <GroundSheet>
          <PageMain className={COLUMN}>{children}</PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}
