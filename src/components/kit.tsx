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
  children: React.ReactNode; tone?: "neutral" | "plain" | "green" | "gold" | "red";
  /** Keep the text's own capitals (reasons people typed): "Player of the match", not "Player Of The Match". */
  asWritten?: boolean;
}) {
  const tones = {
    neutral: "bg-wash text-muted",
    /** Grey, and clear on a card at night too (your role in a team). */
    plain: "bg-ink/[0.09] text-ink/80",
    green: "bg-turf text-pitch",
    gold: "bg-gold-soft text-gold-ink",
    red: "bg-ball-soft text-owe",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${asWritten ? "" : "capitalize"} ${tones[tone]}`}>{children}</span>;
}

/** A number or email that's verified or not: solid, with a sign, so it's clear on every ground, day and night (owner, 30 Dec 2026). */
export function VerifiedPill({ ok = true }: { ok?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full py-0.5 pl-2 pr-2.5 text-xs font-bold ${ok ? "bg-[#0b7f50] text-white" : "bg-[#f5b942] text-[#3a2500]"}`}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={ok ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v8M12 18.5v.1"} />
      </svg>
      {ok ? "Verified" : "Not Verified"}
    </span>
  );
}

/** A quiet line above a list: its name, a thin line, and on the right what helps to read it ("What each stage means ⓘ"). */
export function ListHeading({ children, side, className = "", testId }: { children: React.ReactNode; side?: React.ReactNode; className?: string; testId?: string }) {
  return (
    <div className={`flex min-h-6 items-center gap-2 px-1 text-sm text-muted ${className}`}>
      <p className="font-semibold capitalize">{children}</p>
      <span className="h-px flex-1 bg-line" aria-hidden />
      {side && <p className="flex items-center text-[13px] font-medium" data-testid={testId}>{side}</p>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-[0.6875rem] mt-[1.625rem] flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
      <h2 className="font-display text-xl font-[550] capitalize tracking-[-0.02em]">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card-surface px-6 py-[2.125rem] text-center">
      <p className="text-lg font-[550] capitalize">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-xs text-[15px] text-muted">{children}</div>}
    </div>
  );
}

/** Primary action pinned just above the tab bar. */
export { BottomAction } from "./BottomAction";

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
      role="img" title={grade ? undefined : "New, no history yet"} aria-label={grade ? `Form ${grade}` : "New, no history yet"}>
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
    green: "bg-[linear-gradient(140deg,var(--logo-1),var(--logo-2))] text-white",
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
