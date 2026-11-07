import Link from "next/link";
import { APP } from "@/config/app";

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden>
      <rect width="512" height="512" rx="128" fill="#0b2a1d" />
      <circle cx="256" cy="256" r="150" fill="#c42f2a" />
      <path d="M206 120c38 86 38 186 0 272M306 120c-38 86-38 186 0 272" fill="none" stroke="#fff" strokeOpacity=".85"
        strokeWidth="12" strokeDasharray="4 20" strokeLinecap="round" />
      <path d="M256 92v328" stroke="#e7b43c" strokeWidth="16" strokeLinecap="round" />
    </svg>
  );
}

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <BrandMark />
      <span className="font-display text-2xl font-bold tracking-tight">{APP.name}</span>
    </Link>
  );
}
