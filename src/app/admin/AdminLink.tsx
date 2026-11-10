"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// The choices waiting to show in the address bar. Two quick taps (e.g. "Keep this
// one" then "Merge this one") must build on each other, not on the old address.
let pending: URLSearchParams | null = null;

/**
 * A link on an Admin page that changes some of its choices (?keep=, ?remove=, ?team=…)
 * and keeps the rest. `href` is the same link worked out on the server, for no-JS use.
 */
export function AdminLink({
  href,
  change,
  hash = "",
  className,
  children,
}: {
  href: string;
  change: Record<string, string | null>;
  hash?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const path = usePathname() ?? "/admin";
  // Once the address has caught up, start from it again.
  useEffect(() => {
    pending = null;
  }, [params]);

  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        const next = new URLSearchParams(pending ?? params.toString());
        next.delete("merged");
        for (const [k, v] of Object.entries(change)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        pending = next;
        router.push(`${path}${next.size ? `?${next}` : ""}${hash}`);
      }}
    >
      {children}
    </a>
  );
}
