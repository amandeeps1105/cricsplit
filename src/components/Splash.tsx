"use client";

import { useEffect, useState } from "react";
import { APP } from "@/config/app";

const KEY = "cs-splash-seen";       // this visit (also set by tests)
const EVER = "cs-splash-shown";     // this phone, for good

/**
 * Opening animation: the ball splits along its seam, the gold line draws in,
 * the name rises. Shown only the first time CricSplit is opened on a phone
 * (so opening it from the Home Screen is quick every other time); tap anywhere
 * to skip. A tiny inline script in the layout hides it before the first paint
 * once it has been seen.
 */
export function Splash() {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(KEY) || localStorage.getItem(EVER)) {
        setGone(true);
        return;
      }
      sessionStorage.setItem(KEY, "1");
      localStorage.setItem(EVER, "1");
    } catch {
      /* private mode: just play it */
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setGone(true), reduce ? 1500 : 5000);
    return () => clearTimeout(t);
  }, []);

  if (gone) return null;
  return (
    <div className="splash matchday fixed inset-0 z-[100] flex flex-col items-center justify-center text-white" role="presentation">
      <svg width="132" height="132" viewBox="0 0 512 512" aria-hidden className="splash-mark">
        <defs>
          <radialGradient id="splash-ball" cx=".35" cy=".3" r=".8">
            <stop offset="0" stopColor="#ef5a4c" />
            <stop offset=".6" stopColor="#d02f25" />
            <stop offset="1" stopColor="#8f1b14" />
          </radialGradient>
          <clipPath id="splash-ul"><polygon points="0,0 512,0 0,512" /></clipPath>
          <clipPath id="splash-lr"><polygon points="512,0 512,512 0,512" /></clipPath>
          <clipPath id="splash-c"><circle cx="256" cy="256" r="148" /></clipPath>
        </defs>
        {[
          { clip: "splash-ul", cls: "splash-half-a", seam: -26 },
          { clip: "splash-lr", cls: "splash-half-b", seam: 26 },
        ].map((h) => (
          <g key={h.clip} className={h.cls}>
            <g clipPath={`url(#${h.clip})`}>
              <g clipPath="url(#splash-c)">
                <circle cx="256" cy="256" r="148" fill="url(#splash-ball)" />
                <path d="M90 390 L390 90" stroke="#fff" strokeOpacity=".9" strokeWidth="9" strokeLinecap="round"
                  strokeDasharray="3 19" transform={`translate(${h.seam},${h.seam})`} />
              </g>
            </g>
          </g>
        ))}
        <path className="splash-line" d="M150 362 L362 150" stroke="#e7b43c" strokeWidth="10" strokeLinecap="round"
          pathLength={1} />
      </svg>
      <p className="relative mt-5 font-display text-[2.4rem] font-extrabold leading-none tracking-tight" aria-label={APP.name}>
        {[...APP.name].map((ch, i) => (
          <span key={i} aria-hidden className="splash-letter inline-block" style={{ animationDelay: `${1250 + i * 85}ms` }}>
            {ch}
          </span>
        ))}
        <span aria-hidden className="splash-underline absolute -bottom-2 left-0 h-[3px] w-full rounded-full bg-[#e7b43c]" />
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
