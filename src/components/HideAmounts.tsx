"use client";

import { useEffect, useState } from "react";
import { EyeIcon, EyeOffIcon } from "./icons";

const KEY = "cs-hide-amounts";

/**
 * The eye on the Home card: hides your amounts (blurred) when someone is looking at your phone.
 * Remembered on this phone; applied before the first paint by the script in the layout.
 */
export function HideAmounts() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(document.documentElement.dataset.hide === "1"), []);
  function toggle() {
    const next = !hidden;
    setHidden(next);
    if (next) document.documentElement.dataset.hide = "1";
    else delete document.documentElement.dataset.hide;
    try { if (next) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* fine */ }
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={hidden} aria-label={hidden ? "Show amounts" : "Hide amounts"}
      className="-my-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition hover:text-ink active:scale-95">
      {hidden ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
    </button>
  );
}
