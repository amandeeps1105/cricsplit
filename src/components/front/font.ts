import localFont from "next/font/local";

/** The front page's money, in the narrow figures of a painted scoreboard. The ₹ sign comes from the app's own `rupee`. */
export const saira = localFont({
  src: "../../app/fonts/saira-condensed-semibold.woff2",
  weight: "600",
  display: "swap",
  variable: "--font-saira",
  fallback: ["Arial Narrow", "sans-serif"],
});
