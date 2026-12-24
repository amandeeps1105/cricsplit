import { Ground, GroundSheet } from "./Ground";
import { COLUMN, PHOTO_LABEL, PHOTO_TITLE } from "./GroundHead";

/*
 * The outline of a main tab, shown the moment it's tapped while its data loads: the real photo and grey shapes where the
 * content goes. Screen readers hear "Loading".
 */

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
          <p className={`${PHOTO_LABEL} px-1.5 pt-3.5`}>Your squads</p>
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

/** The Payments tab's outline: the bails, grey shapes for the amount and the cards. */
export function PaymentsSkeleton() {
  return (
    <div data-skeleton aria-busy="true">
      <Ground photo="bails" height={92.31} room={85} top={<>
        <div className={`${COLUMN} pt-[max(1.125rem,env(safe-area-inset-top))]`}>
          <div className="min-h-[2.875rem]" />
          <h1 className="sr-only">Payments</h1>
          <Bar className="ml-1.5 mt-[1.125rem] h-5 w-28 bg-ink/10" />
          <Bar className="ml-1.5 mt-2 h-[4.25rem] w-44 bg-ink/10" />
        </div>
        <div aria-hidden className="h-[calc(var(--u)*82-173px)]" />
      </>}>
        <CardsBelow />
      </Ground>
    </div>
  );
}

/** The Profile tab's outline: the boundary rope, grey shapes for the photo, the strip and the sections. */
export function ProfileSkeleton() {
  return (
    <div data-skeleton aria-busy="true">
      <Ground photo="rope" height={92.31} room={80} top={<>
        <div className={`${COLUMN} pt-[max(1.125rem,env(safe-area-inset-top))]`}>
          <div className="min-h-[2.875rem]" />
          <h1 className="sr-only">Profile</h1>
          <div className="flex items-center gap-4 px-1.5 pt-3">
            <Bar className="h-[4.5rem] w-[4.5rem] !rounded-full bg-ink/10" />
            <div><Bar className="h-8 w-40 bg-ink/10" /><Bar className="mt-2 h-5 w-48 bg-ink/10" /></div>
          </div>
        </div>
        <div aria-hidden className="h-[calc(var(--u)*60-158px)]" />
        <div className={`${COLUMN} pb-4`}><Bar className="h-[3.875rem] w-full !rounded-3xl opacity-80" /></div>
      </>}>
        <CardsBelow />
      </Ground>
    </div>
  );
}

function CardsBelow() {
  return (
    <GroundSheet>
      <main className={COLUMN}>
        <p className="sr-only" role="status">Loading</p>
        <Bar className="h-72 w-full !rounded-3xl" />
        <Bar className="mb-3 mt-7 h-5 w-32" />
        <Bar className="h-72 w-full !rounded-3xl" />
      </main>
    </GroundSheet>
  );
}

function Bar({ className }: { className: string }) {
  return <span aria-hidden className={`block rounded-lg bg-wash motion-safe:animate-pulse ${className}`} />;
}
