import { BackButton, BackLink } from "./BackButton";
import { HeaderBell } from "./HeaderBell";

/** Sticky top bar with an optional back link and a right-hand action. */
export function TopBar({
  back,
  backTo,
  title,
  action,
}: {
  back?: string;
  /** Go back to the previous screen, or to this page if there isn't one. */
  backTo?: string;
  title?: string;
  action?: React.ReactNode;
}) {
  return (
    <>
    {/* The morning sky behind the top of the page; the bar keeps a hint of it as you scroll. */}
    <div aria-hidden className="sky pointer-events-none absolute inset-x-0 top-0 -z-10 h-72" />
    <header className="sticky top-0 z-20 bg-sky-1/70 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-2 px-2 sm:px-4">
        {backTo ? (
          <BackButton fallback={backTo} />
        ) : back ? (
          <BackLink href={back} className="sky-btn" />
        ) : (
          <span className="w-2" />
        )}
        <p className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold capitalize">{title}</p>
        <HeaderBell />
        {action}
      </div>
    </header>
    </>
  );
}

/**
 * The obsidian card: the one dark object on a screen, for the number that matters.
 * Text inside it is light automatically (see `.obs` in globals.css).
 */
export function Scoreboard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`obs ${className}`}>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

/** A labelled figure inside the obsidian card. */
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
  const color = tone === "bail" ? "text-gold-ink" : tone === "ball" ? "text-owe" : "text-ink";
  return (
    <div className="min-w-0">
      <p className="label-mono text-muted">{label}</p>
      <p className={`amount-hero mt-2 ${color} ${size === "lg" ? "text-[2.9rem]" : "text-[1.85rem]"}`}>{value}</p>
    </div>
  );
}

/**
 * A rupee amount in the hero style: light digits, small ₹, faded paise.
 * `paise` shows ".00" (or the real paise) after the rupees.
 */
export function HeroAmount({ paise, className = "", decimals = true }: { paise: number; className?: string; decimals?: boolean }) {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100).toLocaleString("en-IN");
  const rest = String(abs % 100).padStart(2, "0");
  return (
    <span className={`amount-hero ${className}`}>
      {neg && "−"}
      <span className="rs">₹</span>
      {rupees}
      {decimals && <span className="paise">.{rest}</span>}
    </span>
  );
}

const AVATAR_TONES = ["bg-av1 text-av1-ink", "bg-av2 text-av2-ink", "bg-av3 text-av3-ink", "bg-av4 text-av4-ink"];

export function Avatar({ name, size = 40, src }: { name: string; size?: number; src?: string | null }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async"
        className="shrink-0 rounded-full bg-wash object-cover" style={{ width: size, height: size }} />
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
    <span className={`grid shrink-0 place-items-center rounded-full font-display font-bold ${tone}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {initials}
    </span>
  );
}

export function Chip({ children, tone = "neutral", asWritten = false }: {
  children: React.ReactNode; tone?: "neutral" | "green" | "gold" | "red";
  /** Keep the text's own capitals (reasons people typed): "Player of the match", not "Player Of The Match". */
  asWritten?: boolean;
}) {
  const tones = {
    neutral: "bg-wash text-muted",
    green: "bg-turf text-pitch",
    gold: "bg-gold-soft text-gold-ink",
    red: "bg-ball-soft text-owe",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${asWritten ? "" : "capitalize"} ${tones[tone]}`}>{children}</span>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
      <h2 className="font-display text-xl font-semibold capitalize tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-3xl border-[1.5px] border-dashed border-line bg-card/60 px-5 py-9 text-center">
      <p className="font-semibold capitalize">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-xs text-sm text-muted">{children}</div>}
    </div>
  );
}

/** Primary action pinned just above the tab bar. */
export { BottomAction } from "./BottomAction";

/* ---------------------------------------------------------------------------
 * Pavilion design: a morning sky at the top with the obsidian card overlapping it.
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
    <header className={`sky ${tall ? "pb-24" : "pb-6"}`}>
      <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-h-12 items-center justify-between gap-3">
          {back ? (
            <BackLink href={back} className="sky-btn -ml-1" />
          ) : <span />}
          <span className="flex items-center gap-2">
            <HeaderBell />
            {action}
          </span>
        </div>
        <div className="mt-2">
          {eyebrow && <p className="label-mono text-ink/70">{eyebrow}</p>}
          <h1 className="mt-1 font-display text-[1.9rem] font-semibold leading-[1.08] tracking-tight">{title}</h1>
        </div>
      </div>
    </header>
  );
}

/** The obsidian card that sits over the bottom of the HeroHeader. `live` lets its glow drift slowly. */
export function HeroCard({ children, className = "", flush = false, live = false }: {
  children: React.ReactNode; className?: string; flush?: boolean; live?: boolean;
}) {
  return (
    <section className={`obs animate-rise z-10 -mt-20 ${live ? "obs-live" : ""} ${flush ? "" : "p-5"} ${className}`}>
      {children}
    </section>
  );
}

/** A frosted pill for actions in the sky header (Edit, Team profile). */
export const skyPill =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-card/90 bg-card/80 px-4 text-sm font-semibold capitalize text-ink " +
  "shadow-[0_6px_16px_-10px_rgb(16_24_40/0.3)] backdrop-blur-md transition active:scale-95";

const GRADE_STYLE: Record<string, string> = {
  "A+": "bg-[#e2ae34] text-[#2e2003]",
  A: "bg-[#0a7a4d] text-white",
  B: "bg-[#1f8a7e] text-white",
  C: "bg-[#b86e0a] text-white",
  D: "bg-[#c9531c] text-white",
  E: "bg-[#c2352a] text-white",
};

/** Form (A+ to E) as a letter disc, optionally with its label. */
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
    <span className={`grid shrink-0 place-items-center rounded-full font-display font-bold ${grade ? GRADE_STYLE[grade] : "bg-wash text-muted"}`}
      style={{ width: size, height: size, fontSize: size * (!grade ? 0.3 : grade === "A+" ? 0.38 : 0.48) }}
      title={grade ? undefined : "New, no history yet"} aria-label={grade ? `Form ${grade}` : "New, no history yet"}>
      {grade ?? "New"}
    </span>
  );
  if (!pill) return disc;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-card/90 bg-card/80 py-1 pl-1 pr-3 text-sm font-semibold text-ink shadow-[0_6px_16px_-10px_rgb(16_24_40/0.3)] backdrop-blur-md">
      {disc}
      {label}
    </span>
  );
}

/** Round-cornered badge with a team's or opponent's initials (fixture cards). */
/** Under a team's name when another of your teams has the same one: "Captain Rohit Sharma" (W31). */
export function SameNameLine({ label, className = "text-muted" }: { label?: { text: string }; className?: string }) {
  if (!label?.text) return null;
  return <span data-testid="same-name" className={`block break-words text-[13px] font-medium ${className}`}>{label.text}</span>;
}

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
        className="shrink-0 rounded-[32%] bg-card object-cover shadow-[0_10px_20px_-12px_rgb(16_24_40/0.5)]" style={{ width: size, height: size }} />
    );
  }
  const initials = teamInitials(name);
  const tones = {
    green: "bg-[linear-gradient(140deg,#0b3e3f,#15907f)] text-white",
    blue: "bg-[linear-gradient(140deg,#24324a,#4e5f7c)] text-white",
    gold: "bg-[linear-gradient(140deg,#9a3f0c,#f0a040)] text-white",
  };
  return (
    <span className={`grid shrink-0 place-items-center rounded-[32%] font-display font-bold shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_10px_20px_-12px_rgb(16_24_40/0.5)] ${tones[tone]}`}
      style={{ width: size, height: size, fontSize: size * 0.34 }}>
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
