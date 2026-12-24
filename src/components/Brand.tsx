import Link from "next/link";
import { useId } from "react";
import { APP } from "@/config/app";
import { HALVES, SEAMS } from "@/config/brand.mjs";
import { Steady } from "./Steady";

/**
 * The CricSplit mark: a cricket ball split cleanly in two (drawing in src/config/brand.mjs).
 * `tile` = the app icon (white mark on the dark card with its colour glow);
 * `glyph` = the mark alone in the text colour, for beside the name.
 */
export function BrandMark({ size = 28, className = "", variant = "tile" }: {
  size?: number; className?: string; variant?: "tile" | "glyph";
}) {
  const id = useId().replace(/:/g, "");
  if (variant === "glyph") {
    return (
      <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden className={className}>
        {(HALVES as string[]).map((d) => <path key={d} d={d} fill="currentColor" />)}
      </svg>
    );
  }
  const glow: [string, number, number, number, number][] = [
    ["#ffc978", 0.6, -0.02, 0.36, 0.7], ["#ff8fb8", 0.82, 0.14, 0.42, 0.85],
    ["#8faeff", 1, 0.02, 0.3, 0.75], ["#7febc4", 0.98, 0.34, 0.34, 0.6],
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden className={className}>
      <defs><Steady>
        <radialGradient id={`bg${id}`} cx="0" cy="0" r="1.35"><stop offset="0" stopColor="#222c3c" /><stop offset=".62" stopColor="#0c1016" /></radialGradient>
        {glow.map(([c, x, y, r, o], i) => (
          <radialGradient key={c} id={`g${i}${id}`} cx={x} cy={y} r={r}>
            <stop offset="0" stopColor={c} stopOpacity={o} /><stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        <clipPath id={`t${id}`}><rect width="512" height="512" rx="116" /></clipPath>
      </Steady></defs>
      <g clipPath={`url(#t${id})`}>
        <rect width="512" height="512" fill={`url(#bg${id})`} />
        {glow.map((g, i) => <rect key={g[0]} width="512" height="512" fill={`url(#g${i}${id})`} />)}
        <g transform="translate(56.3 56.3) scale(0.78)">
          {(HALVES as string[]).map((d) => <path key={d} d={d} fill="#fff" />)}
          {(SEAMS as string[]).map((d) => (
            <path key={d} d={d} stroke="#0c1016" strokeOpacity=".38" strokeWidth="10" strokeLinecap="round" strokeDasharray="2 20" fill="none" />
          ))}
        </g>
      </g>
    </svg>
  );
}

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2">
      <BrandMark size={26} variant="glyph" />
      <span className="font-display text-xl font-semibold tracking-tight">{APP.name}</span>
    </Link>
  );
}
