"use client";

import { useEffect, useState } from "react";
import { APP } from "@/config/app";
import { halves, seams } from "@/config/brand.mjs";

const KEY = "cs-splash-seen";       // this visit (also set by tests)
const EVER = "cs-splash-shown";     // this phone, for good

/**
 * Opening animation: the ball splits along its cut, a faint line draws in,
 * the name rises. Never in the Home Screen app (its launch screen greets them
 * instead). In a browser, shown only the first time CricSplit is opened on a phone
 * (so opening it from the Home Screen is quick every other time); tap anywhere
 * to skip. Never on the front page, nor after it (owner, 31 Dec 2026). A tiny inline script in the layout hides it before the first paint
 * once it has been seen.
 */
export function Splash() {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    try {
      // Opened from the Home Screen: the launch screen has already greeted them.
      const homeScreen = (navigator as Navigator & { standalone?: boolean }).standalone || window.matchMedia?.("(display-mode: standalone)").matches;
      const front = window.location.pathname === "/";
      const seen = sessionStorage.getItem(KEY) || localStorage.getItem(EVER);
      if (!homeScreen && !seen) {
        sessionStorage.setItem(KEY, "1");
        localStorage.setItem(EVER, "1");
      }
      if (homeScreen || seen || front) {
        setGone(true);
        return;
      }
    } catch {
      /* private mode: just play it (the inline script still keeps it off the front page) */
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setGone(true), reduce ? 1500 : 5000);
    return () => clearTimeout(t);
  }, []);

  if (gone) return null;
  return (
    <div className="splash night-sky fixed inset-0 z-[100] flex flex-col items-center justify-center text-white" role="presentation">
      <svg width="132" height="132" viewBox="0 0 512 512" aria-hidden className="splash-mark">
        {/* The two halves start joined and slide apart along the cut, then the seam line draws in. */}
        {(halves(0) as string[]).map((d, i) => (
          <g key={d} className={i ? "splash-half-b" : "splash-half-a"}>
            <path d={d} fill="#fff" />
            <path d={(seams(0) as string[])[i]} stroke="#0c1016" strokeOpacity=".38" strokeWidth="10" strokeLinecap="round"
              strokeDasharray="2 20" fill="none" />
          </g>
        ))}
        <path className="splash-line" d="M150 362 L362 150" stroke="#fff" strokeOpacity=".35" strokeWidth="6" strokeLinecap="round"
          pathLength={1} />
      </svg>
      <p className="relative mt-5 font-display text-[2.4rem] font-semibold leading-none tracking-tight" aria-label={APP.name}>
        {[...APP.name].map((ch, i) => (
          <span key={i} aria-hidden className="splash-letter inline-block" style={{ animationDelay: `${1250 + i * 85}ms` }}>
            {ch}
          </span>
        ))}
        <span aria-hidden className="splash-underline absolute -bottom-2 left-0 h-[3px] w-full rounded-full bg-[linear-gradient(90deg,#ff8fb8,#ffc978,#7febc4,#8faeff)]" />
      </p>
      <p className="mt-4 text-[15px] font-medium text-white/85" aria-label={APP.tagline}>
        {APP.tagline.split(" ").map((w, i) => (
          <span key={i} aria-hidden className="splash-tagword inline-block" style={{ animationDelay: `${2500 + i * 160}ms` }}>
            {w}&nbsp;
          </span>
        ))}
      </p>
    </div>
  );
}
