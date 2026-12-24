const INPUT =
  "[--field-size:17px] w-full min-h-[3.375rem] rounded-[1.125rem] border border-line bg-field px-4 py-3 text-[17px] font-medium outline-none transition " +
  "placeholder:font-normal placeholder:text-muted/85 focus:border-ink focus:ring-4 focus:ring-ink/10 disabled:opacity-60";

/** Shared class names so every screen looks consistent. */
export const ui = {
  page: "mx-auto w-full max-w-lg px-4 pb-32 pt-4 sm:px-6 sm:pt-8",
  /** For screens that start with a HeroHeader + HeroCard; leaves room for the tab bar. */
  pageHero: "mx-auto w-full max-w-lg px-4 pb-36 sm:px-6",
  shell: "",
  card: "card-surface",
  h1: "font-display text-[2.125rem] font-light leading-[1.08] !tracking-[-0.045em]",
  h2: "font-display text-xl font-[550] tracking-[-0.02em]",
  label: "capitalize mb-1.5 block text-[15px] font-semibold text-ink",
  hint: "text-sm text-muted",
  input: INPUT,
  /** A dropdown: the same box, with its arrow a little in from the edge. */
  select: `${INPUT} select-box`,
  button:
    "capitalize inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-cta px-5 py-3 text-[17px] " +
    "font-[650] text-cta-ink transition duration-200 ease-[var(--ease-spring)] active:scale-95 hover:opacity-90 " +
    "disabled:cursor-not-allowed disabled:opacity-50",
  buttonGhost:
    "capitalize inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full border border-line bg-card px-5 py-3 " +
    "text-[17px] font-[650] text-ink transition duration-200 ease-[var(--ease-spring)] active:scale-95 hover:bg-wash disabled:opacity-60",
  buttonSmall:
    "capitalize inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-[15px] " +
    "font-semibold text-ink transition active:scale-[0.97] hover:bg-wash disabled:opacity-60",
  buttonSmallPrimary:
    "capitalize inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-cta px-4 py-2 text-[15px] font-semibold text-cta-ink " +
    "transition active:scale-[0.97] hover:opacity-90 disabled:opacity-60",
  buttonDanger:
    "capitalize inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-ball px-4 py-2 text-[15px] font-semibold text-white " +
    "transition active:scale-[0.97] hover:brightness-95 disabled:opacity-60",
  /** Green WhatsApp button (white text in both themes). */
  buttonWhatsApp:
    "capitalize inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#0a7a4d] px-5 py-3 text-[17px] " +
    "font-[650] text-white transition duration-200 ease-[var(--ease-spring)] active:scale-95 hover:bg-[#086b43]",
  /** On a photo of the ground: the one main button, and the quieter glass one beside it (put a BendGlass inside). */
  photoButton:
    "inline-flex min-h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-cta px-5 text-[17px] font-[650] capitalize " +
    "text-cta-ink transition duration-200 ease-[var(--ease-spring)] active:scale-95",
  photoGlass:
    "relative inline-flex min-h-14 shrink-0 items-center justify-center rounded-full px-6 text-[17px] font-[650] capitalize text-ink " +
    "transition duration-200 ease-[var(--ease-spring)] active:scale-95",
  /** A small glass button in the row with the back arrow. */
  photoPill:
    "glass glass-strong inline-flex min-h-[2.875rem] items-center rounded-full px-4 text-[15px] font-semibold capitalize text-ink " +
    "transition duration-200 ease-[var(--ease-spring)] active:scale-95",
  /** One line in the "…" menu (components/MoreMenu.tsx). */
  moreItem:
    "flex min-h-[3.25rem] w-full items-center gap-3 border-t border-line px-1.5 py-2 text-left font-semibold first:border-t-0 active:opacity-70",
  error: "rounded-2xl bg-ball-soft px-4 py-3 text-sm font-medium text-owe",
  success: "rounded-2xl bg-turf px-4 py-3 text-sm font-medium text-pitch",
  /** Short labels, buttons and tags read in Capitalised Words; sentences stay as written. */
  cap: "capitalize",
  link: "font-semibold capitalize text-ink underline decoration-ink/25 underline-offset-4 hover:decoration-ink",
};
