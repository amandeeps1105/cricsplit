import localFont from "next/font/local";

/** Text and numbers. Only the Latin set; the ₹ sign comes from `rupee` below. */
export const urbanist = localFont({
  src: "./fonts/urbanist-latin-wght.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-urbanist",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

/** Just the ₹ sign (1 KB), drawn to match the rest of the text. */
export const rupee = localFont({
  src: "./fonts/rupee.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-rupee",
  adjustFontFallback: false,
});
