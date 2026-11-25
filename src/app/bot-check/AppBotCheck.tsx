"use client";

import { useEffect } from "react";
import { BOT_CHECK_ON, useBotCheck } from "@/components/BotCheck";

declare global {
  interface Window { ReactNativeWebView?: { postMessage(message: string): void } }
}

const BARE = [
  "[role=note], .splash, .rotate-notice, [data-tabbar] { display: none !important; }",
  ".app-root { display: block !important; }",
  "html, body { background: transparent !important; }",
].join("\n");

/** Runs the same bot check as the website's login and hands the answer to the app. */
export function AppBotCheck() {
  const send = (message: { token?: string | null; off?: boolean }) =>
    window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  const bot = useBotCheck((token) => send({ token }));
  useEffect(() => {
    if (!BOT_CHECK_ON) send({ off: true });
  }, []);
  return (
    <div className="flex min-h-[70px] items-center justify-center bg-transparent">
      {/* Inside the app this page is a thin strip, so the website's extras stay out of it:
          no Beta strip, splash, tab bar, or "turn your phone upright" notice (a short,
          wide strip looks like a phone held sideways). */}
      <style>{BARE}</style>
      {bot.element}
    </div>
  );
}
