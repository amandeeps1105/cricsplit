/**
 * App-wide identity. Renaming the app = editing this file only.
 */
export const APP = {
  name: "CricSplit",
  domain: "cricsplit.com",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "https://cricsplit.com",
  supportEmail: "hello@cricsplit.com",
  tagline: "Split match costs. Settle up fast.",
} as const;
