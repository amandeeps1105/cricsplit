"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const KEY = "cs-speed-check";
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** "/teams/<id>/players" → "/teams/[id]/players": the kind of screen, never which one. */
export function screenOf(path: string) {
  return path.replace(ID, "[id]").replace(/\/$/, "") || "/";
}

/**
 * Admin only: how long a tap takes on this phone, from the tap until the new
 * screen's content is on screen (a page outline doesn't count). Players' taps
 * are never recorded; the database ignores anyone but the admin.
 */
export function SpeedCheck() {
  const path = usePathname();
  const tap = useRef<{ at: number; to: string } | null>(null);
  const admin = useRef<boolean | null>(null);

  // Is this the admin? Asked once per visit.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved !== null) { admin.current = saved === "1"; return; }
    } catch {}
    createClient().rpc("is_admin_account").then(({ data }) => {
      admin.current = data === true;
      try { sessionStorage.setItem(KEY, admin.current ? "1" : "0"); } catch {}
    });
  }, []);

  // A tap on a link to another screen of the app starts the clock.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!admin.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.origin !== location.origin || a.pathname === location.pathname) return;
      tap.current = { at: performance.now(), to: a.pathname };
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new screen arrived: stop the clock once its real content (not the outline) is showing.
  useEffect(() => {
    const t = tap.current;
    if (!t || t.to !== path) return;
    tap.current = null;
    let frame = 0;
    const started = performance.now();
    const check = () => {
      if (document.querySelector("[data-skeleton]") && performance.now() - started < 15000) {
        frame = requestAnimationFrame(check);
        return;
      }
      const ms = Math.round(performance.now() - t.at);
      createClient().rpc("log_nav_timing", { p_route: screenOf(path), p_ms: ms }).then(() => {}, () => {});
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [path]);

  return null;
}
