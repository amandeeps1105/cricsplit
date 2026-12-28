"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isPreviousScreen } from "./BackButton";

type Move = "tab" | "in" | "back";
const TABS = ["/dashboard", "/teams", "/payments", "/profile"];
/** A tab not ready within this is shown without waiting, so the screen never stands still. */
const TAB_WAIT_MS = 180;

/**
 * Movement between screens (owner, 28 Dec 2026): a soft fade between the four tabs, a short slide when something opens, the reverse
 * for our back arrow. The phone's own back swipe has its own movement, so it gets none.
 */
export function PageMotion() {
  const path = usePathname();
  const move = useRef<{ kind: Move; at: number } | null>(null);
  const arrived = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const m = move.current;
    move.current = null;
    if (arrived.current) { arrived.current(); arrived.current = null; return; }
    const root = document.querySelector<HTMLElement>(".app-root");
    if (!m || !root || Date.now() - m.at > 15000) return;
    root.dataset.move = m.kind;
    const done = () => { delete root.dataset.move; };
    const t = setTimeout(done, 320);
    return () => { clearTimeout(t); done(); };
  }, [path]);

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const onClick = (e: MouseEvent) => {
      move.current = null;
      if (calm.matches || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const at = e.target as Element | null;
      if (at?.closest?.('button[aria-label="Back"]')) { move.current = { kind: "back", at: Date.now() }; return; }
      const a = at?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      const tab = TABS.includes(url.pathname);
      const kind: Move = tab && (a.hasAttribute("data-tab") || TABS.includes(location.pathname)) ? "tab"
        : a.getAttribute("aria-label") === "Back" || isPreviousScreen(url.pathname) ? "back" : "in";
      move.current = { kind, at: Date.now() };
      if (kind !== "tab" || !document.startViewTransition) return;
      // The phone keeps a picture of the old tab and fades it into the new one; it holds still until the new one is there.
      arrived.current?.();
      let here = () => {};
      const ready = new Promise<void>((r) => { here = r; });
      arrived.current = here;
      const html = document.documentElement;
      html.dataset.tabFade = "";
      const vt = document.startViewTransition(() => ready);
      const late = setTimeout(() => {
        if (arrived.current === here) arrived.current = null;
        here();
        vt.skipTransition();
      }, TAB_WAIT_MS);
      vt.ready.catch(() => {}).finally(() => clearTimeout(late));
      vt.finished.catch(() => {}).finally(() => { if (!arrived.current) delete html.dataset.tabFade; });
    };
    // The phone's own back swipe or button: no movement of ours on top.
    const onPop = () => { if (move.current?.kind !== "back") move.current = null; };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => { document.removeEventListener("click", onClick, true); window.removeEventListener("popstate", onPop); };
  }, []);
  return null;
}
