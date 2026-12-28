import { BendGlass } from "./BendGlass";
import { BackLink } from "./BackButton";
import { CountUp } from "./CountUp";
import { HeaderBell } from "./HeaderBell";
import { Steady } from "./Steady";
import Link from "next/link";

/** The page's column: same width as the cards and the bottom bar. */
export const COLUMN = "mx-auto w-full max-w-lg px-4 sm:px-6";
/** A screen's name: large, medium weight (owner, 24 Dec 2026; it was thin). */
export const PHOTO_TITLE = "min-w-0 break-words font-display text-[2.625rem] font-medium leading-[1.08] !tracking-[-0.045em]";
export const PHOTO_LINE = "break-words text-[17px] font-medium leading-snug text-ink/85";
/** The same line when it's a short label ("Your squads", "Left to pay"): capitals (owner, 24 Dec 2026). Names, dates, counts and
    sentences keep PHOTO_LINE. Both take the same height. */
export const PHOTO_LABEL = "break-words text-[13px] font-[650] uppercase leading-[1.46rem] tracking-[0.08em] text-ink/85";

/**
 * What stands on the photo at the top of a screen: back arrow, bell and the screen's own buttons, then its name.
 * `space` leaves the photo free under the words: [% of the screen's width, less this many pixels].
 */
export function GroundHead({ back, start, lead, actions, bell = true, space, column = COLUMN, children }: {
  back?: string;
  /** Wider than the usual column (Admin's lists on a computer). */
  column?: string;
  /** Instead of the plain back arrow: the screen's own arrow with words beside it (Pay: "Step 1 of 2"). */
  start?: React.ReactNode;
  /** A button just left of the bell (Teams: "Start a New Team"). */
  lead?: React.ReactNode;
  actions?: React.ReactNode;
  /** Off where the bell would lead to the page itself. */
  bell?: boolean;
  space: [number, number]; children: React.ReactNode;
}) {
  return (
    <>
      <header className={`${column} pt-[max(1.125rem,env(safe-area-inset-top))]`}>
        <div className="flex min-h-[2.875rem] items-center justify-between gap-3">
          {start ?? (back ? <BackLink href={back} className="sky-btn" /> : <span />)}
          <span className="flex shrink-0 items-center gap-2.5"><Steady>{lead}</Steady>{bell && <HeaderBell />}<Steady>{actions}</Steady></span>
        </div>
        <div className="px-1.5"><Steady>{children}</Steady></div>
      </header>
      <div aria-hidden className="shrink-0" style={{ height: `calc(var(--u) * ${space[0]} - ${space[1]}px)` }} />
    </>
  );
}

/** The size at which an amount fits: "₹1,080" is large, "₹12,34,567.50" smaller. `room` is the free width, in % of the screen's. */
function fitAmount(paise: number, room: number) {
  const chars = Math.floor(Math.abs(paise) / 100).toLocaleString("en-IN").length + (paise % 100 ? 3 : 0);
  return `${Math.round((10 * room) / (0.56 * chars + 0.45)) / 10}cqw`;
}

/** The big thin amount on the photo. Paise show only when there are some. */
export function PhotoAmount({ paise, room = 86, className = "", testId }: { paise: number; room?: number; className?: string; testId?: string }) {
  return (
    <p className={`ground-amount -ml-0.5 mt-0.5 ${className}`} style={{ "--fit": fitAmount(paise, room) } as React.CSSProperties} data-testid={testId}>
      <CountUp paise={paise} decimals={paise % 100 !== 0} />
    </p>
  );
}

export interface BoardFact { label: string; value: React.ReactNode; href?: string }

/** The scoreboard strip: two or three facts, each a link if it leads somewhere. */
export function Board({ facts, label = "At a glance" }: { facts: BoardFact[]; label?: string }) {
  return (
    <div role="group" aria-label={label} className="board"><Steady>
      <BendGlass className="glass-strong rounded-[1.5rem]" />
      {facts.map((f) => {
        const body = <><small>{f.label}</small><b className="numerals">{f.value}</b></>;
        return !f.href ? <div key={f.label}>{body}</div>
          : f.href.startsWith("#") ? <a key={f.label} href={f.href}>{body}</a>
          : <Link key={f.label} href={f.href}>{body}</Link>;
      })}
    </Steady></div>
  );
}
