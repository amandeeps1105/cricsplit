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
