/**
 * App-wide identity. Renaming the app = editing this file only.
 */
import { APP_INFO } from "@shared/app";

export const APP = {
  name: APP_INFO.name,
  domain: APP_INFO.domain,
  url: process.env.NEXT_PUBLIC_APP_URL ?? APP_INFO.liveUrl,
  supportEmail: APP_INFO.supportEmail,
  /** The WhatsApp number login codes come from (shown so players recognise the message). */
  whatsappNumber: APP_INFO.whatsappNumber,
  tagline: APP_INFO.tagline,
} as const;

/**
 * Which copy of the app this is. "beta" = beta.cricsplit.com with its own test
 * database; anything else = the live app. Set NEXT_PUBLIC_APP_ENV=beta in Vercel's
 * Preview settings.
 */
export const IS_BETA = process.env.NEXT_PUBLIC_APP_ENV === "beta";
