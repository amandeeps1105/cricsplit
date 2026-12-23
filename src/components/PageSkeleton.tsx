import { Ground, GroundSheet } from "./Ground";
import { COLUMN, PHOTO_LINE, PHOTO_TITLE } from "./GroundHead";
import { HeroHeader } from "./kit";
import { ui } from "./ui";

/**
 * The outline of a main tab, shown the moment it's tapped while its data loads:
 * the real header and grey shapes where the content goes. Screen readers hear "Loading".
 */
export function PageSkeleton({ title, eyebrow, hero = true, rows = 4 }: {
  title?: string; eyebrow?: string; hero?: boolean; rows?: number;
}) {
  return (
    <div data-skeleton aria-busy="true">
      <HeroHeader title={title ?? <Bar className="h-8 w-44 bg-ink/10" />} eyebrow={eyebrow ?? <Bar className="mb-1 h-4 w-24 bg-ink/10" />} tall={hero} />
      <main className={hero ? ui.pageHero : `${ui.pageHero} pt-4`}>
        <p className="sr-only" role="status">Loading</p>
        {hero && (
          <div className="obs z-10 -mt-20 space-y-3 p-5">
            <Bar className="h-4 w-24" />
            <Bar className="h-11 w-40" />
            <Bar className="h-2.5 w-full" />
            <Bar className="h-12 w-full rounded-2xl" />
          </div>
        )}
        <Bar className="mb-3 mt-7 h-5 w-32" />
        <div className={`${ui.card} divide-y divide-line`}>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5">
              <Bar className="h-10 w-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bar className="h-4 w-2/5" />
                <Bar className="h-3 w-3/5" />
              </div>
              <Bar className="h-4 w-14" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

/** Home's outline: the stadium, with grey shapes for the amount, the strip, the button and the match ticket. */
export function HomeSkeleton() {
  const col = "mx-auto w-full max-w-lg px-4 sm:px-6";
  return (
    <div data-skeleton aria-busy="true">
      <Ground photo="stadium" height={141.54} room={132} top={<>
        <div className={`${col} h-[calc(var(--u)*90-0.5rem)] pt-20`}>
          <Bar className="h-5 w-32 bg-ink/10" />
          <Bar className="mt-3 h-14 w-44 bg-ink/10" />
        </div>
        <div className={`${col} space-y-3 pb-[1.125rem]`}>
          <Bar className="h-[3.875rem] w-full !rounded-3xl opacity-80" />
          <Bar className="h-14 w-full !rounded-full opacity-80" />
        </div>
      </>}>
      <GroundSheet>
          <main className={col}>
            <p className="sr-only" role="status">Loading</p>
            <Bar className="mb-3 h-5 w-32" />
            <Bar className="h-32 w-full !rounded-3xl" />
            <Bar className="mb-3 mt-7 h-5 w-32" />
            <Bar className="h-32 w-full !rounded-3xl" />
          </main>
        </GroundSheet>
      </Ground>
    </div>
  );
}

/** The Teams tab's outline: the boundary rope, its name, and grey team cards. */
export function TeamsSkeleton() {
  return (
    <div data-skeleton aria-busy="true">
      <Ground photo="rope" height={92.31} room={80} top={<>
        <div className={`${COLUMN} pt-[max(1.125rem,env(safe-area-inset-top))]`}>
          <div className="min-h-[2.875rem]" />
          <p className={`${PHOTO_LINE} px-1.5 pt-3.5`}>Your squads</p>
          <h1 className={`${PHOTO_TITLE} px-1.5`}>Teams</h1>
        </div>
        <div aria-hidden className="h-[calc(var(--u)*81-148px)]" />
      </>}>
        <GroundSheet>
          <main className={COLUMN}>
            <p className="sr-only" role="status">Loading</p>
            <Bar className="h-36 w-full !rounded-3xl" />
            <Bar className="mt-3 h-36 w-full !rounded-3xl" />
          </main>
        </GroundSheet>
      </Ground>
    </div>
  );
}

function Bar({ className }: { className: string }) {
  return <span aria-hidden className={`block rounded-lg bg-wash motion-safe:animate-pulse ${className}`} />;
}
