/** Shared class names so every screen looks consistent. */
export const ui = {
  page: "min-h-dvh px-4 py-6 sm:py-10",
  shell: "mx-auto w-full max-w-md",
  card: "rounded-2xl border border-line bg-white p-5 shadow-sm",
  h1: "text-2xl font-bold tracking-tight",
  label: "block text-sm font-medium mb-1.5",
  hint: "text-sm text-muted",
  input:
    "w-full rounded-xl border border-line bg-white px-3.5 py-3 text-base outline-none transition " +
    "focus:border-pitch-600 focus:ring-2 focus:ring-pitch-100 disabled:opacity-60",
  button:
    "inline-flex w-full items-center justify-center rounded-xl bg-pitch-700 px-4 py-3 text-base font-semibold " +
    "text-white transition hover:bg-pitch-800 disabled:cursor-not-allowed disabled:opacity-60",
  buttonGhost:
    "inline-flex w-full items-center justify-center rounded-xl border border-line bg-white px-4 py-3 text-base " +
    "font-medium transition hover:bg-pitch-50 disabled:opacity-60",
  error: "rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800",
  link: "font-medium text-pitch-700 underline-offset-2 hover:underline",
};
