"use client";

import { useEffect, useRef, useState } from "react";
import { Steady } from "./Steady";

export type GroundPhoto = "stadium" | "aerial" | "stumps" | "crease" | "bails" | "coin" | "rope" | "ball";

/**
 * The cricket ground behind the top of a screen, by day or under lights (docs/under-lights/README.md says which photo
 * each screen uses). Only the current mode's picture is downloaded. `height` is in % of the screen's width (a large phone's, at most).
 * `sky` adds the moving sky: Home only.
 */
export function Ground({ photo, height, sky = false, className = "", top, room, children }: {
  photo: GroundPhoto; height: number; sky?: boolean; className?: string;
  /** What stands on the photo. */
  top: React.ReactNode;
  /** How tall `top` usually is, in % of the screen's width. When it's taller (large text, a long heading), the photo
      slides down with it under plain sky, so the words never run over the stands. */
  room: number;
  children: React.ReactNode;
}) {
  return (
    <div className={`ground ${className}`}>
      <div className="ground-top">
        <div aria-hidden data-ground={photo} className="ground-photo" style={{ height: `calc(var(--u) * ${height})`, top: `max(0px, calc(100% - var(--u) * ${room}))`, backgroundImage: `var(--ph-${photo})` }}>
          {sky && <LiveSky top={`calc((var(--u) - 1cqw) * ${height * 0.4})`} />}
        </div>
        <Steady>{top}</Steady>
      </div>
      <Steady>{children}</Steady>
    </div>
  );
}

/** Clouds, a few birds by day and one shooting star by night. Starts after the page is usable; never with "Reduce motion". */
function LiveSky({ top }: { /** Keeps the sky on the photo's sky where a wide screen crops the photo. */ top: string }) {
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
    <div className="live-sky" style={{ top }} data-testid="live-sky">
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

/** The part of the screen below the photo, with rounded corners. It ends on the mown grass and the rope, as every page does (owner, 30 Dec 2026). */
export function GroundSheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="ground-sheet ground-rope">
      <Steady>{children}</Steady>
      <Grass />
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

/** A page without a photo: at least as tall as the screen, and it ends on the grass and the rope too. */
export function RopePage({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rope-page ground-rope ${className}`}><Steady>{children}</Steady><Grass /></div>;
}
