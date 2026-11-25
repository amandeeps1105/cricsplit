import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { CONFIG } from "@/lib/config";

/**
 * Bot check on login (Cloudflare Turnstile), the same one the website uses: a small
 * page on our site (/bot-check) runs it and hands the answer to the app. Players
 * almost never see it; Cloudflare only shows a tick box when it's unsure.
 * If the website has it switched off, the page says so and the app sends codes
 * without it, so this ships safely before the switch is on.
 */
const WAIT_MS = 20_000;
type Mode = "loading" | "on" | "off" | "unavailable";
type Message = { token?: string | null; off?: boolean };

export function useBotCheck() {
  const [mode, setMode] = useState<Mode>("loading");
  const [round, setRound] = useState(0);
  const modeRef = useRef<Mode>("loading");
  // The latest answer from the page: a token, null if the check failed, or none yet.
  const answer = useRef<{ token: string | null } | null>(null);
  const waiting = useRef<((t: string | null | undefined) => void)[]>([]);

  const settle = useCallback((next: Mode, t: string | null | undefined) => {
    modeRef.current = next;
    setMode(next);
    answer.current = next === "on" ? { token: t ?? null } : null;
    const all = waiting.current;
    waiting.current = [];
    all.forEach((resolve) => resolve(t));
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: Message;
    try { m = JSON.parse(e.nativeEvent.data) as Message; } catch { return; }
    if (m.off) settle("off", undefined);
    else if ("token" in m) settle("on", m.token ?? null);
  }, [settle]);

  // Our page didn't load (no signal, site down): send without an answer. If the
  // check is switched on, Supabase refuses and the player sees why.
  const onFail = useCallback(() => settle("unavailable", undefined), [settle]);

  /** One fresh answer: undefined when the check is off, "" if it failed. */
  const getToken = useCallback(async (): Promise<string | undefined> => {
    const now = modeRef.current;
    if (now === "off" || now === "unavailable") return undefined;
    let t: string | null | undefined = answer.current ? answer.current.token : undefined;
    if (!answer.current) {
      t = await new Promise<string | null | undefined>((resolve) => {
        waiting.current.push(resolve);
        setTimeout(() => resolve(null), WAIT_MS);
      });
    }
    if (modeRef.current === "off" || modeRef.current === "unavailable") return undefined;
    // Each answer works once: load the page again for "Resend code".
    answer.current = null;
    setRound((r) => r + 1);
    return t ?? "";
  }, []);

  const element = mode === "off" || mode === "unavailable" ? null : (
    <View style={{ height: 70, marginTop: 4 }} testID="bot-check">
      <WebView key={round} source={{ uri: `${CONFIG.site}/bot-check` }} onMessage={onMessage}
        onError={onFail} onHttpError={onFail} originWhitelist={["https://*"]} javaScriptEnabled
        style={{ backgroundColor: "transparent" }} setSupportMultipleWindows={false} />
    </View>
  );
  return { element, getToken };
}

