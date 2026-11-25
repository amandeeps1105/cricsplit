"use client";

import { useEffect } from "react";
import { BOT_CHECK_ON, useBotCheck } from "@/components/BotCheck";

declare global {
  interface Window { ReactNativeWebView?: { postMessage(message: string): void } }
}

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
      {/* Inside the app: no Beta strip above the check. */}
      <style>{"[role=note]{display:none}"}</style>
      {bot.element}
    </div>
  );
}
