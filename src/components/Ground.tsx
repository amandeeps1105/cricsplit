"use client";

import { useEffect, useRef, useState } from "react";

export type GroundPhoto = "stadium" | "aerial" | "stumps" | "crease" | "bails" | "coin" | "rope" | "ball";

/**
 * The cricket ground behind the top of a screen, by day or under lights (docs/under-lights/README.md says which photo
 * each screen uses). Only the current mode's picture is downloaded. `height` is in % of the screen's width.
 * `sky` adds the moving sky: Home only.
 */
export function Ground({ photo, height, sky = false, className = "", children }: {
  photo: GroundPhoto; height: number; sky?: boolean; className?: string; children: React.ReactNode;
}) {
  return (
    <div className={`ground ${className}`}>
      <div aria-hidden data-ground={photo} className="ground-photo" style={{ height: `${height}cqw`, backgroundImage: `var(--ph-${photo})` }}>
        {sky && <LiveSky />}
      </div>
      {children}
    </div>
  );
}

/** Clouds, a few birds by day and one shooting star by night. Starts after the page is usable; never with "Reduce motion". */
function LiveSky() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout>;
    const start = () => { timer = setTimeout(() => setOn(true), 600); };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => { clearTimeout(timer); window.removeEventListener("load", start); };
  }, []);
  if (!on) return null;
  return (
    <div className="live-sky" data-testid="live-sky">
      <b />
      <svg className="sky-birds" viewBox="0 0 60 30" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round">
        <path style={{ animationDelay: "0.00s" }} d="M2 16q2.2-2.6 4 0q1.8-2.6 4 0" />
        <path style={{ animationDelay: "-0.37s" }} d="M13 10q2.2-2.6 4 0q1.8-2.6 4 0" />
        <path style={{ animationDelay: "-0.74s" }} d="M22 19q2.2-2.6 4 0q1.8-2.6 4 0" />
        <path style={{ animationDelay: "-1.11s" }} d="M31 6q2.2-2.6 4 0q1.8-2.6 4 0" />
        <path style={{ animationDelay: "-1.48s" }} d="M40 14q2.2-2.6 4 0q1.8-2.6 4 0" />
        <path style={{ animationDelay: "-1.85s" }} d="M50 9q2.2-2.6 4 0q1.8-2.6 4 0" />
      </svg>
      <span className="sky-shoot" />
    </div>
  );
}

/** Mown grass and the boundary rope at the end of a screen. Downloaded only when the person scrolls near it. */
export function Grass() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) setNear(true); }, { rootMargin: "500px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, [near]);
  return <div ref={ref} aria-hidden data-near={near ? "" : undefined} className="grass" />;
}
