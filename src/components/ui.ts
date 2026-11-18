/** Shared class names so every screen looks consistent. */
export const ui = {
  page: "mx-auto w-full max-w-lg px-4 pb-32 pt-4 sm:px-6 sm:pt-8",
  /** For screens that start with a HeroHeader + HeroCard; leaves room for the tab bar. */
  pageHero: "mx-auto w-full max-w-lg px-4 pb-36 sm:px-6",
  shell: "",
  card: "rounded-3xl border border-line bg-card shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)]",
  h1: "font-display text-[1.9rem] font-semibold leading-tight",
  h2: "font-display text-xl font-semibold tracking-tight",
  label: "capitalize mb-1.5 block text-sm font-semibold text-muted",
  hint: "text-sm text-muted",
  input:
    "w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-base font-medium outline-none transition " +
    "placeholder:font-normal placeholder:text-muted/70 focus:border-ink focus:ring-4 focus:ring-ink/10 disabled:opacity-60",
  button:
    "capitalize inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-cta px-5 py-3 text-base " +
    "font-semibold text-cta-ink shadow-[0_14px_26px_-16px_rgb(11_15_20/0.6)] transition active:scale-[0.98] hover:opacity-90 " +
    "disabled:cursor-not-allowed disabled:opacity-50",
  buttonGhost:
    "capitalize inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full border border-line bg-card px-5 py-3 " +
    "text-base font-semibold text-ink transition active:scale-[0.98] hover:bg-wash disabled:opacity-60",
  buttonSmall:
    "capitalize inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-sm " +
    "font-semibold text-ink transition active:scale-[0.97] hover:bg-wash disabled:opacity-60",
  buttonSmallPrimary:
    "capitalize inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-cta px-4 py-2 text-sm font-semibold text-cta-ink " +
    "transition active:scale-[0.97] hover:opacity-90 disabled:opacity-60",
  buttonDanger:
    "capitalize inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ball px-4 py-2 text-sm font-semibold text-white " +
    "transition active:scale-[0.97] hover:brightness-95 disabled:opacity-60",
  /** Green WhatsApp button (white text in both themes). */
  buttonWhatsApp:
    "capitalize inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#0a7a4d] px-5 py-3 text-base " +
    "font-semibold text-white shadow-[0_14px_26px_-16px_rgb(10_122_77/0.7)] transition active:scale-[0.98] hover:bg-[#086b43]",
  error: "rounded-2xl bg-ball-soft px-4 py-3 text-sm font-medium text-owe",
  success: "rounded-2xl bg-turf px-4 py-3 text-sm font-medium text-pitch",
  /** Short labels, buttons and tags read in Capitalised Words; sentences stay as written. */
  cap: "capitalize",
  link: "font-semibold capitalize text-ink underline decoration-ink/25 underline-offset-4 hover:decoration-ink",
};
