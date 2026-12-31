"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** The front page's menu, on the website's other pages. It stays at the top and gets a plain background once you scroll. */
export function SiteNav() {
  const path = usePathname();
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const look = () => setSolid(window.scrollY > 60);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  return (
    <header className={`nav${solid ? " solid" : ""}`}>
      <Link className="brand" href="/" aria-label="CricSplit, front page">
        <svg viewBox="96 96 320 320" aria-hidden="true"><path className="ha" d="M362.1 149.9A150 150 0 0 0 149.9 362.1Z" /><path className="hb" d="M149.9 362.1A150 150 0 0 0 362.1 149.9Z" /></svg>
        CricSplit
      </Link>
      <nav aria-label="Menu">
        <Link className="quiet" href="/login" aria-current={path === "/login" ? "page" : undefined}>Log In</Link>
        <Link className="cta" href="/teams/new" prefetch={false}>Request a Team</Link>
      </nav>
    </header>
  );
}

export function BackToTop() {
  return <button className="quiet totop" type="button" onClick={() => window.scrollTo({ top: 0, behavior: glide() })}>Back to Top</button>;
}

/** Smooth, unless the visitor asked for less movement. */
export const glide = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
