import { Ground, GroundSheet } from "@/components/Ground";
import { COLUMN, GroundHead, PHOTO_LINE, PHOTO_TITLE } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { PageMain } from "@/components/Steady";

/** On a computer, Players, Teams and Matches use more of the width (owner, 24 Dec 2026). On a phone it's the usual column. */
const WIDE = "mx-auto w-full max-w-5xl px-4 sm:px-6";

/** Admin's first screen, and its lock screens: the ground from above, "Admin", and the strip if there is one. */
export function AdminGround({ line, strip, children }: { line: React.ReactNode; strip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <GroundPreload photo="aerial" />
      <Ground photo="aerial" height={153.85} room={81} className="ground-bright" top={<>
        <GroundHead back="/profile" space={strip ? [64, 148] : [79, 148]}>
          <p className={`${PHOTO_LINE} pt-3.5`}>{line}</p>
          <h1 className={PHOTO_TITLE}>Admin</h1>
        </GroundHead>
        {strip && <div className={`${COLUMN} pb-4`}>{strip}</div>}
      </>}>
        <GroundSheet>
          <PageMain className={`${COLUMN} [&>*:first-child]:mt-0`}>{children}</PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}

/** Every other Admin screen: no photo, a back arrow to Admin, a short line and the name. */
export function AdminPage({ line, title, wide = false, children }: { line: React.ReactNode; title: string; wide?: boolean; children: React.ReactNode }) {
  const column = wide ? WIDE : COLUMN;
  return (
    <div className="min-h-dvh pb-36">
      <GroundHead back="/admin" bell={false} column={column} space={[0, 0]}>
        <p className={`${PHOTO_LINE} pt-3.5`}>{line}</p>
        <h1 className={PHOTO_TITLE}>{title}</h1>
      </GroundHead>
      <PageMain className={`${column} pt-6`}>{children}</PageMain>
    </div>
  );
}
