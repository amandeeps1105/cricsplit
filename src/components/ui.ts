/** Shared class names so every screen looks consistent. */
export const ui = {
  page: "mx-auto w-full max-w-lg px-4 pb-28 pt-4 sm:px-6 sm:pt-8",
  /** For screens that start with a HeroHeader + HeroCard; leaves room for the tab bar. */
  pageHero: "mx-auto w-full max-w-lg px-4 pb-32 sm:px-6",
  shell: "",
  card: "rounded-2xl border border-line bg-white",
  h1: "font-display text-[1.85rem] font-extrabold leading-tight",
  h2: "font-display text-xl font-extrabold tracking-tight",
  label: "capitalize mb-1.5 block text-sm font-semibold",
  hint: "text-sm text-muted",
  input:
    "w-full rounded-xl border border-line bg-white px-3.5 py-3 text-base outline-none transition " +
    "placeholder:text-muted/60 focus:border-outfield focus:ring-4 focus:ring-turf disabled:opacity-60",
  button:
    "capitalize inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-outfield px-4 py-3 text-base " +
    "font-semibold text-white transition active:scale-[0.99] hover:bg-outfield-deep disabled:cursor-not-allowed disabled:opacity-60",
  buttonGhost:
    "capitalize inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-3 " +
    "text-base font-semibold transition hover:bg-turf disabled:opacity-60",
  buttonSmall:
    "capitalize inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm " +
    "font-semibold transition hover:bg-turf disabled:opacity-60",
  buttonSmallPrimary:
    "capitalize inline-flex items-center justify-center gap-1.5 rounded-lg bg-outfield px-3 py-1.5 text-sm font-semibold text-white " +
    "transition hover:bg-outfield-deep disabled:opacity-60",
  buttonDanger:
    "capitalize inline-flex items-center justify-center gap-1.5 rounded-lg bg-ball px-3 py-1.5 text-sm font-semibold text-white " +
    "transition hover:brightness-95 disabled:opacity-60",
  error: "rounded-xl bg-ball-soft px-3.5 py-2.5 text-sm text-ball",
  success: "rounded-xl bg-turf px-3.5 py-2.5 text-sm text-outfield-deep",
  /** Short labels, buttons and tags read in Capitalised Words; sentences stay as written. */
  cap: "capitalize",
  link: "font-semibold capitalize text-outfield underline-offset-2 hover:underline",
};
