"use client";

import { useEffect } from "react";

/**
 * Android Chrome shows its own menu when a link or picture is held down; CSS
 * can't switch that off, so it's stopped here. Only for touch: a right-click
 * with a mouse still works, and text and fields keep their menus.
 */
export function NoLongPressMenu() {
  useEffect(() => {
    const stop = (e: Event) => {
      const touch = (e as PointerEvent).pointerType === "touch" || window.matchMedia("(hover: none)").matches;
      if (!touch) return;
      const el = e.target as Element | null;
      if (el?.closest?.("a, button, img")) e.preventDefault();
    };
    document.addEventListener("contextmenu", stop);
    return () => document.removeEventListener("contextmenu", stop);
  }, []);
  return null;
}
