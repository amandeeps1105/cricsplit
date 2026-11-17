"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/players", label: "Players" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/matches", label: "Matches" },
  { href: "/admin/activity", label: "Activity" },
  { href: "/admin/messages", label: "Messages" },
  { href: "/admin/announcements", label: "Announcements" },
];

/** Section tabs under the admin header; scrolls sideways on small phones. */
export function AdminNav() {
  const path = usePathname() ?? "/admin";
  return (
    <nav aria-label="Admin sections" className="-mx-4 mt-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1.5">
        {SECTIONS.map((s) => {
          const on = s.href === "/admin" ? path === "/admin" : path.startsWith(s.href);
          return (
            <li key={s.href}>
              <Link href={s.href} aria-current={on ? "page" : undefined}
                className={`block rounded-full px-4 py-2 text-sm font-bold capitalize transition ${
                  on ? "bg-white text-pitch shadow-sm" : "bg-white/10 text-white/85 hover:bg-white/20"
                }`}>
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
