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
        <p className="min-w-0 flex-1 truncate font-display text-lg font-extrabold capitalize">{title}</p>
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
      <p className="text-[13px] font-medium capitalize text-board-text">{label}</p>
      <p className={`numerals ${color} ${size === "lg" ? "text-[2.9rem]" : "text-[1.85rem]"} font-extrabold leading-[0.95]`}>
        {value}
      </p>
    </div>
  );
}

const AVATAR_TONES = ["bg-[#d9eadf] text-outfield-deep", "bg-[#f6e6c4] text-[#7a5410]", "bg-[#e3e8f4] text-[#2d3f6b]", "bg-[#f4dedc] text-[#7d221e]"];

export function Avatar({ name, size = 40, src }: { name: string; size?: number; src?: string | null }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async"
        className="shrink-0 rounded-full bg-[#eef1ee] object-cover" style={{ width: size, height: size }} />
    );
  }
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
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${tones[tone]}`}>{children}</span>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex items-end justify-between gap-3">
      <h2 className="font-display text-xl font-extrabold capitalize tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white/60 px-5 py-8 text-center">
      <p className="font-semibold capitalize">{title}</p>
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

/* ---------------------------------------------------------------------------
 * Matchday design: green striped header with a white card overlapping it.
 * ------------------------------------------------------------------------- */

export function HeroHeader({
  back,
  eyebrow,
  title,
  action,
  tall = true,
}: {
  back?: string;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  action?: React.ReactNode;
  tall?: boolean;
}) {
  return (
    <header className={`matchday text-white ${tall ? "pb-24" : "pb-6"}`}>
      <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-h-12 items-center justify-between gap-3">
          {back ? (
            <Link href={back} aria-label="Back"
              className="-ml-2 grid h-10 w-10 place-items-center rounded-full transition hover:bg-white/15 active:bg-white/25">
              <BackIcon size={22} />
            </Link>
          ) : <span />}
          {action}
        </div>
        <div className="mt-1">
          {eyebrow && <p className="text-sm font-medium capitalize text-white/80">{eyebrow}</p>}
          <h1 className="font-display text-[1.75rem] font-extrabold leading-tight tracking-tight">{title}</h1>
        </div>
      </div>
    </header>
  );
}

/** The white card that sits over the bottom of the HeroHeader. */
export function HeroCard({ children, className = "", flush = false }: { children: React.ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`animate-rise relative z-10 -mt-20 overflow-hidden rounded-[1.6rem] bg-white shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)] ${flush ? "" : "p-5"} ${className}`}>
      {children}
    </section>
  );
}

const GRADE_STYLE: Record<string, string> = {
  "A+": "bg-[#e7b43c] text-[#3d2a03]",
  A: "bg-turf-deep text-white",
  B: "bg-[#2f9e8f] text-white",
  C: "bg-[#d98b1f] text-white",
  D: "bg-[#e0662a] text-white",
  E: "bg-ball text-white",
};

/** Pay Grade as a letter disc, optionally with its label. */
export function GradeBadge({
  grade,
  label,
  size = 28,
  pill = false,
}: {
  grade: string | null;
  label?: string;
  size?: number;
  pill?: boolean;
}) {
  const disc = (
    <span className={`grid shrink-0 place-items-center rounded-full font-display font-extrabold ${grade ? GRADE_STYLE[grade] : "bg-[#e4ebe6] text-muted"}`}
      style={{ width: size, height: size, fontSize: size * (grade === "A+" ? 0.4 : 0.48) }}>
      {grade ?? "–"}
    </span>
  );
  if (!pill) return disc;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-3 text-sm font-bold text-turf-deep shadow-sm">
      {disc}
      {label}
    </span>
  );
}

/** Round badge with a team's or opponent's initials (fixture cards). */
export function TeamBadge({
  name,
  tone = "green",
  size = 46,
  logoUrl,
}: {
  name: string;
  tone?: "green" | "blue" | "gold";
  size?: number;
  logoUrl?: string | null;
}) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logoUrl} alt="" width={size} height={size} loading="lazy"
        className="shrink-0 rounded-full bg-white object-cover ring-2 ring-white/80" style={{ width: size, height: size }} />
    );
  }
  const initials = teamInitials(name);
  const tones = { green: "bg-turf-bright", blue: "bg-[#3b5bdb]", gold: "bg-[#e7b43c] text-[#3d2a03]" };
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-display font-extrabold text-white ${tones[tone]}`}
      style={{ width: size, height: size, fontSize: size * 0.32 }}>
      {initials}
    </span>
  );
}

/** "Office XI" -> "OX", "TCS" -> "TCS", "Weekend Warriors" -> "WW". */
export function teamInitials(name: string) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) {
    const w = words[0];
    return /^[A-Z0-9]{2,4}$/.test(w) ? w : w.slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}
