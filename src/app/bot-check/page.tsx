import type { Metadata } from "next";
import { AppBotCheck } from "./AppBotCheck";

export const metadata: Metadata = { title: "Security check", robots: { index: false, follow: false } };

/** The mobile app's login bot check (opened inside the app; see mobile/src/components/BotCheck.tsx). */
export default function BotCheckPage() {
  return <AppBotCheck />;
}
