"use client";

/**
 * Bot check on login (Cloudflare Turnstile, 25 Nov 2026). Real players almost never
 * see it: it runs quietly and only shows a tick box if Cloudflare is unsure.
 * Supabase checks the answer before it sends a WhatsApp code.
 *
 * Off until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set (then switch on "CAPTCHA protection"
 * in Supabase Auth with the matching secret key, never before: codes would stop).
 */
import { useCallback, useEffect, useRef } from "react";

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
export const BOT_CHECK_ON = TURNSTILE_SITE_KEY !== "";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const WAIT_MS = 30_000;

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window { turnstile?: Turnstile }
}

let loading: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("bot check didn't load")); };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * `element` goes on the page; `getToken()` gives one fresh answer (or "" if the
 * check failed, so Supabase refuses with a clear message; undefined when it's off).
 * `onDemand` (login, 28 Dec 2026): Cloudflare's check is about 1.6 MB, so it waits for `start()` (the number box is used) or, at the
 * latest, for `getToken()`. No code is ever sent without its answer.
 */
export function useBotCheck(onAnswer?: (token: string | null) => void, { onDemand = false }: { onDemand?: boolean } = {}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  // The latest answer: a token, null if the check failed, or none yet.
  const latest = useRef<{ token: string | null } | null>(null);
  const waiting = useRef<((t: string | null) => void)[]>([]);
  const used = useRef(false);
  const onAnswerRef = useRef(onAnswer);
  useEffect(() => { onAnswerRef.current = onAnswer; }, [onAnswer]);

  const answer = useCallback((t: string | null) => {
    latest.current = { token: t };
    onAnswerRef.current?.(t);
    const all = waiting.current;
    waiting.current = [];
    all.forEach((resolve) => resolve(t));
  }, []);

  const gone = useRef(false);
  const starting = useRef(false);
  /** Loads the check and starts it. Safe to call again: it only starts once, and tries again if it couldn't load. */
  const start = useCallback(() => {
    if (!BOT_CHECK_ON || starting.current || widget.current) return;
    starting.current = true;
    // It couldn't load earlier (a weak signal): that's no answer, so forget it and wait for this one.
    if (latest.current?.token === null) latest.current = null;
    loadTurnstile()
      .then(() => {
        if (gone.current || !box.current || !window.turnstile) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action: "login",
          appearance: "interaction-only",
          callback: (t: string) => answer(t),
          "expired-callback": () => { latest.current = null; },
          "error-callback": () => answer(null),
        });
      })
      .catch(() => answer(null))
      .finally(() => { starting.current = false; });
  }, [answer]);

  useEffect(() => {
    gone.current = false;
    if (!onDemand) start();
    return () => {
      gone.current = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [onDemand, start]);

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!BOT_CHECK_ON) return undefined;
    // The last answer was used for the previous code ("Resend code"): ask afresh now, not
    // straight after sending, so the code step shows no second check.
    if (used.current) {
      used.current = false;
      latest.current = null;
      if (widget.current) window.turnstile?.reset(widget.current);
    }
    start();
    let t = latest.current ? latest.current.token : null;
    if (!latest.current) {
      t = await new Promise<string | null>((resolve) => {
        waiting.current.push(resolve);
        setTimeout(() => resolve(null), WAIT_MS);
      });
    }
    // Each answer works once; the next getToken asks for a fresh one.
    latest.current = null;
    used.current = true;
    return t ?? "";
  }, [start]);

  const element = BOT_CHECK_ON ? <div ref={box} className="flex justify-center empty:hidden" data-testid="bot-check" /> : null;
  return { element, getToken, start };
}
