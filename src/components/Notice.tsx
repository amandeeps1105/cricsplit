import Link from "next/link";
import { ChevronIcon } from "./icons";
import { ui } from "./ui";

/** Something waiting for this person: how many, what, and where to deal with it. */
export function Notice({ href, count, title, children }: { href: string; count: number; title: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={`${ui.card} mb-3 flex items-center gap-3 px-4 py-3.5 transition active:scale-[0.99]`}>
      <span className="numerals grid h-10 min-w-10 shrink-0 place-items-center rounded-[0.875rem] bg-cta px-2 text-base font-bold text-cta-ink">{count}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold capitalize">{title}</span>
        <span className="block break-words text-sm text-muted">{children}</span>
      </span>
      <ChevronIcon size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
