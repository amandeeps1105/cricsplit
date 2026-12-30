import { RopePage } from "./Ground";
import { BackButton } from "./BackButton";
import { Brand } from "./Brand";
import { COLUMN, GroundHead, PHOTO_LABEL, PHOTO_LINE, PHOTO_TITLE } from "./GroundHead";
import { PageMain } from "./Steady";

/**
 * A calm page without a photo: a short line, the name, the contents. At the top: `back` (an arrow to a fixed screen), `backTo` (to the
 * screen before, or here if there isn't one), `brand` (for people who may not be logged in), or nothing.
 */
export function PlainPage({ back, backTo, brand = false, label, line, title, column = COLUMN, children }: {
  back?: string; backTo?: string; brand?: boolean; /** A short label, in capitals. */ label?: string; /** A name or a sentence, as written. */ line?: React.ReactNode; title: React.ReactNode; column?: string; children: React.ReactNode;
}) {
  return (
    <RopePage>
      <GroundHead back={back} start={backTo ? <BackButton fallback={backTo} /> : brand ? <Brand /> : undefined} bell={false} column={column} space={[0, 0]}>
        <p className={`${label ? PHOTO_LABEL : PHOTO_LINE} pt-3.5`}>{label ?? line}</p>
        <h1 className={PHOTO_TITLE}>{title}</h1>
      </GroundHead>
      <PageMain className={`${column} pt-6`}>{children}</PageMain>
    </RopePage>
  );
}

/** A short note in the middle, under a card or a button. */
export function PageNote({ children }: { children: React.ReactNode }) {
  return <p className="mx-auto mt-4 max-w-sm text-balance px-2 text-center text-sm leading-relaxed text-muted">{children}</p>;
}

/** How something turned out: a tick, or a warning, in a card. */
export function Verdict({ tone, icon, title, children }: { tone: "good" | "careful" | "bad"; icon: React.ReactNode; title?: React.ReactNode; children: React.ReactNode }) {
  const look = { good: "card-surface", careful: "rounded-[1.625rem] bg-gold-soft text-gold-ink", bad: "rounded-[1.625rem] bg-ball-soft text-owe" }[tone];
  return (
    <div className={`${look} flex items-center gap-3.5 p-[1.125rem]`} role={tone === "bad" ? "alert" : "status"}>
      <span className={`shrink-0 ${tone === "good" ? "text-pitch" : ""}`}>{icon}</span>
      <div className="min-w-0">
        {title && <p className="mb-0.5 font-semibold">{title}</p>}
        <p className={title ? `text-sm ${tone === "good" ? "text-muted" : ""}` : "text-[15px] leading-relaxed"}>{children}</p>
      </div>
    </div>
  );
}
