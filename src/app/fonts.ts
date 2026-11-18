import localFont from "next/font/local";

/** Text and numbers. Only the Latin set; the ₹ sign comes from `rupee` below. */
export const urbanist = localFont({
  src: "./fonts/urbanist-latin-wght.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-urbanist",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

/** Small labels, dates and payment references. Not preloaded: it only styles small text. */
export const plexMono = localFont({
  src: "./fonts/ibm-plex-mono-latin-500.woff2",
  weight: "500",
  display: "swap",
  preload: false,
  variable: "--font-plex-mono",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

/** Just the ₹ sign (1 KB), drawn to match the rest of the text. */
export const rupee = localFont({
  src: "./fonts/rupee.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-rupee",
  adjustFontFallback: false,
});
