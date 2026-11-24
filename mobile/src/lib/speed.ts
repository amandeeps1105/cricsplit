import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

/**
 * Admin's phone only: how long a screen takes from the tap until its content is there,
 * kept with the website's numbers (Admin → Speed on your phone, src/components/SpeedCheck.tsx).
 * Only the kind of screen ("/app/team/[id]", never which team) and the time. The database
 * ignores anyone but the admin, and we don't even send for other players.
 */

/** When this run of the app started (as near as the app's code can tell). */
export const APP_STARTED_AT = Date.now();
let lastTapAt = 0;
let admin: Promise<boolean> | null = null;
let openLogged = false;

/** Called by every router.push / navigate (prefetch.ts): the clock starts at the tap. */
export function noteTap() {
  lastTapAt = Date.now();
}

function isAdmin() {
  admin ??= Promise.resolve(supabase.rpc("is_admin_account")).then((r) => r.data === true, () => false);
  return admin;
}

/** Forget on log out (the next login may be someone else). */
export function resetSpeed() {
  admin = null;
}

export function logTiming(route: string, ms: number) {
  isAdmin().then((yes) => {
    if (yes) Promise.resolve(supabase.rpc("log_nav_timing", { p_route: route, p_ms: Math.round(Math.max(0, Math.min(ms, 60000))) })).catch(() => {});
  });
}

/**
 * Record one screen's wait once its content shows (`ready`). Starts at the tap that
 * opened it (or when the screen appeared, for a tab switch or a link from outside).
 * `open`: Home also records the whole wait from the app starting ("/app/open").
 */
export function useScreenTiming(route: string, ready: boolean, open = false) {
  const [start] = useState(() => {
    const now = Date.now();
    return now - lastTapAt < 2000 ? lastTapAt : now;
  });
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const now = Date.now();
    logTiming(route, now - start);
    if (open && !openLogged) {
      openLogged = true;
      logTiming("/app/open", now - APP_STARTED_AT);
    }
  }, [ready, route, start, open]);
}
