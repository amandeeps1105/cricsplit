"use client";

import { useEffect } from "react";

const THEME_COLOR = { light: "#aecbe4", dark: "#090f19" } as const;

/** Puts this device's saved choices back on the page. Safe to call any time; storage is the truth. */
export function applySavedChoices(root: HTMLElement = document.documentElement) {
  let theme: string | null = null;
  let hide = false;
  try {
    theme = localStorage.getItem("cs-theme");
    hide = !!localStorage.getItem("cs-hide-amounts");
  } catch { return; /* storage blocked: nothing saved to keep */ }
  if ((theme === "light" || theme === "dark") && root.dataset.theme !== theme) root.dataset.theme = theme;
  if (hide && root.dataset.hide !== "1") root.dataset.hide = "1";
  // The phone's status bar follows the chosen theme too, not only the phone's own setting.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.dataset.auto ??= m.content;
    m.content = theme === "light" || theme === "dark" ? THEME_COLOR[theme] : m.dataset.auto;
  });
}

/**
 * Keeps Light/Dark and "Hide amounts" on the page (owner, 13 Dec 2026).
 * The script in the layout sets them before the first paint, but now and then React redraws the whole
 * page after a small loading mismatch (React error #418) and that wipes them off <html>: the site then
 * followed a dark phone in Light mode, and amounts could show while hidden. This watches <html> and
 * puts back whatever was wiped, straight from this device's saved choices.
 */
export function KeepChoices() {
  useEffect(() => {
    const root = document.documentElement;
    applySavedChoices(root);
    const watch = new MutationObserver(() => applySavedChoices(root));
    watch.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-hide"] });
    // Another tab changed a choice: follow it here too.
    const onStorage = (e: StorageEvent) => {
      if (e.key === "cs-theme" && !e.newValue) delete root.dataset.theme;
      if (e.key === "cs-hide-amounts" && !e.newValue) delete root.dataset.hide;
      applySavedChoices(root);
    };
    window.addEventListener("storage", onStorage);
    return () => { watch.disconnect(); window.removeEventListener("storage", onStorage); };
  }, []);
  return null;
}
