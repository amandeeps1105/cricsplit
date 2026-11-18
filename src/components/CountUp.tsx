"use client";

import { useEffect, useRef } from "react";

/**
 * A hero rupee amount (light digits, small ₹, faded paise) whose rupees count up
 * from zero once when the screen opens, in under a second.
 * The real amount is in the page from the start (screen readers and copy/paste get it);
 * the count-up is skipped when the phone asks for reduced motion, and in automated browsers.
 */
export function CountUp({ paise, className = "", decimals = true }: { paise: number; className?: string; decimals?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, "0");
  const text = rupees.toLocaleString("en-IN");

  useEffect(() => {
    const el = ref.current;
    if (!el || rupees < 10) return;
    if (navigator.webdriver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = Math.round(rupees * eased).toLocaleString("en-IN");
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text;
    };
  }, [rupees, text]);

  return (
    <span className={`amount-hero ${className}`}>
      {paise < 0 && "−"}
      <span className="rs">₹</span>
      <span ref={ref}>{text}</span>
      {decimals && <span className="paise">.{rest}</span>}
    </span>
  );
}
