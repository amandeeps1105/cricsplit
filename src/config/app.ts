/**
 * App-wide identity. Renaming the app = editing this file only.
 */
export const APP = {
  name: "CricSplit",
  domain: "cricsplit.com",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "https://cricsplit.com",
  supportEmail: "hello@cricsplit.com",
  /** The WhatsApp number login codes come from (shown so players recognise the message). */
  whatsappNumber: "+91 92057 01105",
  tagline: "Split match costs. Settle up fast.",
} as const;

/**
 * Which copy of the app this is. "beta" = beta.cricsplit.com with its own test
 * database; anything else = the live app. Set NEXT_PUBLIC_APP_ENV=beta in Vercel's
 * Preview settings.
 */
export const IS_BETA = process.env.NEXT_PUBLIC_APP_ENV === "beta";
