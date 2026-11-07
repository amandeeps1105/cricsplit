import Link from "next/link";
import { APP } from "@/config/app";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-bold tracking-tight text-pitch-800">
      <span aria-hidden className="relative inline-block h-6 w-6 rounded-full bg-ball shadow-inner">
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 border-l border-dashed border-white/70" />
      </span>
      <span className="text-lg">{APP.name}</span>
    </Link>
  );
}
