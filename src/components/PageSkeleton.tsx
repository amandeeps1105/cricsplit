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
      <HeroHeader title={title ?? <Bar className="h-8 w-44 bg-white/25" />} eyebrow={eyebrow ?? <Bar className="mb-1 h-4 w-24 bg-white/20" />} tall={hero} />
      <main className={hero ? ui.pageHero : `${ui.pageHero} pt-4`}>
        <p className="sr-only" role="status">Loading</p>
        {hero && (
          <div className="relative z-10 -mt-20 space-y-3 rounded-[1.6rem] bg-card p-5 shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)]">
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

function Bar({ className }: { className: string }) {
  return <span aria-hidden className={`block rounded-lg bg-wash motion-safe:animate-pulse ${className}`} />;
}
