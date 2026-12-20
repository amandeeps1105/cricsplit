"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/players", label: "Players" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/team-requests", label: "Team requests" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/matches", label: "Matches" },
  { href: "/admin/activity", label: "Activity" },
  { href: "/admin/messages", label: "Messages" },
  { href: "/admin/logins", label: "Login changes" },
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
                className={`block min-h-10 rounded-full px-4 py-2 text-sm font-semibold capitalize transition ${
                  on ? "bg-cta text-cta-ink shadow-sm" : "border border-card/90 bg-card/80 text-ink backdrop-blur-md hover:bg-card"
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
