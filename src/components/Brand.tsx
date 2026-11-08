import Link from "next/link";
import { useId } from "react";
import { APP } from "@/config/app";

/** The CricSplit mark: a cricket ball split cleanly along its seam. */
export function BrandMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden className={className}>
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#11734a" />
          <stop offset="1" stopColor="#083a24" />
        </linearGradient>
        <radialGradient id={`ball${id}`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#ef5a4c" />
          <stop offset=".6" stopColor="#d02f25" />
          <stop offset="1" stopColor="#8f1b14" />
        </radialGradient>
        <clipPath id={`ul${id}`}><polygon points="0,0 512,0 0,512" /></clipPath>
        <clipPath id={`lr${id}`}><polygon points="512,0 512,512 0,512" /></clipPath>
        <clipPath id={`c${id}`}><circle cx="256" cy="256" r="148" /></clipPath>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg${id})`} />
      {[
        { clip: `ul${id}`, t: -16, seam: -26 },
        { clip: `lr${id}`, t: 16, seam: 26 },
      ].map((h) => (
        <g key={h.clip} className="brand-half" transform={`translate(${h.t},${h.t})`} clipPath={`url(#${h.clip})`}>
          <g clipPath={`url(#c${id})`}>
            <circle cx="256" cy="256" r="148" fill={`url(#ball${id})`} />
            <path d="M90 390 L390 90" stroke="#fff" strokeOpacity=".9" strokeWidth="9" strokeLinecap="round"
              strokeDasharray="3 19" transform={`translate(${h.seam},${h.seam})`} />
          </g>
        </g>
      ))}
      <path className="brand-line" d="M150 362 L362 150" stroke="#e7b43c" strokeWidth="10" strokeLinecap="round" />
    </svg>
  );
}

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <BrandMark />
      <span className="font-display text-2xl font-extrabold tracking-tight">{APP.name}</span>
    </Link>
  );
}
