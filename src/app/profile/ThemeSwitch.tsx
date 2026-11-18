"use client";

import { useEffect, useState } from "react";

type Theme = "auto" | "light" | "dark";
const OPTIONS: { value: Theme; label: string; hint: string }[] = [
  { value: "auto", label: "Auto", hint: "Follows your phone" },
  { value: "light", label: "Light", hint: "Always light" },
  { value: "dark", label: "Dark", hint: "Always dark" },
];

/** Auto / Light / Dark, remembered on this device. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("auto");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("cs-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    } catch {
      /* storage blocked: stays on Auto */
    }
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    if (next === "auto") delete root.dataset.theme;
    else root.dataset.theme = next;
    try {
      if (next === "auto") localStorage.removeItem("cs-theme");
      else localStorage.setItem("cs-theme", next);
    } catch {
      /* storage blocked: applies until the app is closed */
    }
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-wash p-1" role="radiogroup" aria-label="Appearance">
        {OPTIONS.map((o) => {
          const on = theme === o.value;
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => choose(o.value)}
              className={`rounded-xl px-3 py-2 text-sm font-bold transition ${on ? "bg-card text-pitch shadow-sm" : "text-muted"}`}>
              {o.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-muted">{OPTIONS.find((o) => o.value === theme)?.hint}. Saved on this device.</p>
    </div>
  );
}
