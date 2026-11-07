import Link from "next/link";
import { BackIcon } from "./icons";

/** Sticky top bar with an optional back link and a right-hand action. */
export function TopBar({
  back,
  title,
  action,
}: {
  back?: string;
  title?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-chalk/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-2 px-2 sm:px-4">
        {back ? (
          <Link href={back} aria-label="Back"
            className="grid h-10 w-10 place-items-center rounded-full text-ink transition hover:bg-turf">
            <BackIcon size={22} />
          </Link>
        ) : (
          <span className="w-2" />
        )}
        <p className="min-w-0 flex-1 truncate font-display text-lg font-extrabold">{title}</p>
        {action}
      </div>
    </header>
  );
}

/**
 * The scoreboard: dark outfield panel with mowed stripes. Used for the one
 * number that matters most on each screen.
 */
export function Scoreboard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section
      className={`outfield-stripes relative overflow-hidden rounded-[1.4rem] text-white shadow-[0_18px_40px_-24px_rgb(11_42_29/0.8)] ${className}`}
    >
      {/* Boundary rope */}
      <div className="pointer-events-none absolute inset-2 rounded-[1.1rem] border border-white/10" />
      <div className="relative p-5 sm:p-6">{children}</div>
    </section>
  );
}

/** A labelled figure inside the scoreboard. */
export function BoardFigure({
  label,
  value,
  tone = "white",
  size = "lg",
}: {
  label: string;
  value: React.ReactNode;
  tone?: "white" | "bail" | "ball";
  size?: "lg" | "md";
}) {
  const color = tone === "bail" ? "text-bail" : tone === "ball" ? "text-[#ff8a7a]" : "text-white";
  return (
    <div className="min-w-0">
      <p className="text-[13px] font-medium text-board-text">{label}</p>
      <p className={`numerals ${color} ${size === "lg" ? "text-[2.9rem]" : "text-[1.85rem]"} font-extrabold leading-[0.95]`}>
        {value}
      </p>
    </div>
  );
}

const AVATAR_TONES = ["bg-[#d9eadf] text-outfield-deep", "bg-[#f6e6c4] text-[#7a5410]", "bg-[#e3e8f4] text-[#2d3f6b]", "bg-[#f4dedc] text-[#7d221e]"];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";
  const tone = AVATAR_TONES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-display font-extrabold ${tone}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden>
      {initials}
    </span>
  );
}

export function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "green" | "gold" | "red" }) {
  const tones = {
    neutral: "bg-[#eef1ee] text-muted",
    green: "bg-turf text-outfield-deep",
    gold: "bg-[#fbf0d2] text-[#7a5410]",
    red: "bg-ball-soft text-ball",
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex items-end justify-between gap-3">
      <h2 className="font-display text-xl font-extrabold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white/60 px-5 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

/** Primary action pinned to the bottom of the screen on phones. */
export function BottomAction({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/70 bg-chalk/90 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md">
      <div className="mx-auto w-full max-w-lg">{children}</div>
    </div>
  );
}
