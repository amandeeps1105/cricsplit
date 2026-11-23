/** App-wide identity both apps share. Renaming the app = editing this file (and src/config/app.ts for the website). */
export const APP_INFO = {
  name: "CricSplit",
  domain: "cricsplit.com",
  liveUrl: "https://cricsplit.com",
  betaUrl: "https://beta.cricsplit.com",
  supportEmail: "hello@cricsplit.com",
  /** The WhatsApp number login codes come from (shown so players recognise the message). */
  whatsappNumber: "+91 92057 01105",
  tagline: "Split match costs. Settle up fast.",
} as const;
