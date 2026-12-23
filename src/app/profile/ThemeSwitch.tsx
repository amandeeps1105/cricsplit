"use client";

import { useEffect, useState } from "react";
import { GlassTabs } from "@/components/GlassTabs";
import { MoonIcon, PhoneIcon, SunIcon } from "@/components/icons";

type Theme = "auto" | "light" | "dark";
const OPTIONS: { value: Theme; label: string; hint: string }[] = [
  { value: "auto", label: "Auto", hint: "Follows your phone" },
  { value: "light", label: "Day", hint: "Always light" },
  { value: "dark", label: "Night", hint: "Always dark" },
];

/** Auto / Day (light) / Night (dark), remembered on this device. */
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
      <GlassTabs kind="radio" label="Appearance" value={theme} onPick={(id) => choose(id as Theme)}
        options={OPTIONS.map((o) => ({ id: o.value, label: (
          <>{o.value === "auto" ? <PhoneIcon size={16} /> : o.value === "light" ? <SunIcon size={16} /> : <MoonIcon size={16} />}{o.label}</>
        ) }))} />
      <p className="mt-2.5 text-center text-sm text-muted">{OPTIONS.find((o) => o.value === theme)?.hint}. Saved on this device.</p>
    </div>
  );
}
