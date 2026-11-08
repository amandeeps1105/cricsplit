import { TopBar } from "./kit";
import { ui } from "./ui";

/** Shimmering placeholder block. */
export function Bone({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-[#dfe6e1] ${className}`} />;
}

/**
 * Shown the instant a screen is tapped, while its data loads, so every tap
 * responds immediately. Mirrors the Matchday layout: green header with a
 * card over it, then a list.
 */
export function ScreenSkeleton({ bar = true, rows = 4, board = true }: { bar?: boolean; rows?: number; board?: boolean }) {
  return (
    <>
      {board ? (
        <header className="matchday pb-24">
          <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-4 sm:px-6">
            <div className="h-10" />
            <div className="mt-1 h-3.5 w-24 animate-pulse rounded bg-white/30" />
            <div className="mt-2 h-7 w-44 animate-pulse rounded-lg bg-white/35" />
          </div>
        </header>
      ) : (
        bar && <TopBar title="" />
      )}
      <main className={board ? ui.pageHero : ui.page} aria-busy="true" aria-label="Loading">
        {board && (
          <div className="relative z-10 -mt-20 rounded-[1.6rem] bg-white p-5 shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)]">
            <Bone className="h-3.5 w-20" />
            <Bone className="mt-3 h-11 w-40" />
            <Bone className="mt-4 h-12 w-full rounded-2xl" />
          </div>
        )}
        <Bone className="mb-3 mt-7 h-5 w-28" />
        <div className="space-y-2.5">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-[1.25rem] bg-white px-4 py-4">
              <Bone className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bone className="h-3.5 w-1/2" />
                <Bone className="h-3 w-1/3" />
              </div>
              <Bone className="h-5 w-14" />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
