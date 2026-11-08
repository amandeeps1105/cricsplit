import { TopBar } from "./kit";
import { ui } from "./ui";

/** Shimmering placeholder block. */
export function Bone({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-[#dfe6e1] ${className}`} />;
}

/**
 * Shown the instant a screen is tapped, while its data loads, so every tap
 * responds immediately.
 */
export function ScreenSkeleton({ bar = true, rows = 4, board = true }: { bar?: boolean; rows?: number; board?: boolean }) {
  return (
    <>
      {bar && <TopBar title="" />}
      <main className={ui.page} aria-busy="true" aria-label="Loading">
        {board && (
          <div className="outfield-stripes rounded-[1.4rem] p-5">
            <div className="h-3 w-24 animate-pulse rounded bg-white/15" />
            <div className="mt-3 h-11 w-40 animate-pulse rounded-lg bg-white/20" />
            <div className="mt-6 h-px bg-board-line" />
            <div className="mt-3 h-3 w-32 animate-pulse rounded bg-white/15" />
          </div>
        )}
        <Bone className="mb-3 mt-7 h-5 w-28" />
        <div className={`${ui.card} divide-y divide-line`}>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-4">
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
