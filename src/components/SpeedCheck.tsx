"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const KEY = "cs-speed-check";
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** "/teams/<id>/players" → "/teams/[id]/players": the kind of screen, never which one. */
export function screenOf(path: string) {
  return path.replace(ID, "[id]").replace(/^\/join\/.+/, "/join/[code]").replace(/\/$/, "") || "/";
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

  // Opened from the Home Screen: /start.html noted the moment it opened. Once Home's
  // content is showing, record the whole wait ("/open") and the server's share of it
  // ("/open/server": from asking for Home until its first byte arrived). Two more moments since the icon was tapped (28 Dec 2026):
  // "/open/asked", when Home was asked for, and "/open/visible", when it could be seen ("/open" ends later, once taps work).
  useEffect(() => {
    let openAt = 0;
    try {
      openAt = Number(sessionStorage.getItem("cs-open-at") ?? 0);
      sessionStorage.removeItem("cs-open-at");
    } catch {}
    if (!openAt) return;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const server = nav ? Math.round(nav.responseStart - nav.requestStart) : null;
    let frame = 0;
    const started = performance.now();
    const check = () => {
      if (document.querySelector("[data-skeleton]") && performance.now() - started < 15000) {
        frame = requestAnimationFrame(check);
        return;
      }
      const total = Math.min(60000, Math.max(0, Date.now() - openAt));
      const send = (tries: number) => {
        if (admin.current === null && tries < 50) { setTimeout(() => send(tries + 1), 200); return; }
        if (!admin.current) return;
        const db = createClient();
        db.rpc("log_nav_timing", { p_route: "/open", p_ms: total }).then(() => {}, () => {});
        const since = (at: number) => Math.min(60000, Math.max(0, Math.round(performance.timeOrigin + at - openAt)));
        const seen = performance.getEntriesByName("first-contentful-paint")[0]?.startTime;
        db.rpc("log_nav_timing", { p_route: "/open/asked", p_ms: since(0) }).then(() => {}, () => {});
        if (seen !== undefined) db.rpc("log_nav_timing", { p_route: "/open/visible", p_ms: since(seen) }).then(() => {}, () => {});
        if (server !== null && server >= 0) db.rpc("log_nav_timing", { p_route: "/open/server", p_ms: Math.min(60000, server) }).then(() => {}, () => {});
      };
      send(0);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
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
