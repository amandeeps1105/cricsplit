"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "../lib/supabase/client";
import { badgeText } from "../lib/notification-link";
import { BellIcon } from "./icons";

/** Newest announcement time this phone has seen on the Notifications screen. */
export const ANNOUNCEMENT_SEEN = "cs-bell-seen";
/** Fired after items are marked read, so the badge updates without waiting for the next screen. */
export const BELL_REFRESH = "cs-bell-refresh";

/** Screens where the bell would get in the way: signing in, the welcome step, the list itself. */
const HIDDEN = [/^\/$/, /^\/login/, /^\/welcome/, /^\/verify-phone/, /^\/auth\//, /^\/check\//, /^\/notifications/];

type Status = { count: number };
/** While the app is open, check for new ones this often (only when it's on screen). */
const REFRESH_MS = 60_000;
// Kept between screens so the badge shows at once while it refreshes.
let last: Status | null = null;

/**
 * The bell in the header of every signed-in screen: how many unread notifications, plus 1
 * for an announcement this phone hasn't seen yet (9+ cap). Always a number, never a dot.
 * Refreshes on each screen change, when the app comes back to the foreground, and once a
 * minute while it's on screen; no live connection needed. Signed out, it shows nothing.
 */
export function HeaderBell() {
  const path = usePathname();
  const [status, setStatus] = useState<Status | null>(last);
  const hidden = HIDDEN.some((r) => r.test(path));

  useEffect(() => {
    if (hidden) return;
    let live = true;
    const supabase = createClient();
    const load = async () => {
      const { data, error } = await supabase.rpc("my_bell_status");
      if (!live || error) return;
      const row = ((data ?? []) as { unread: number; newest_announcement: string | null }[])[0];
      if (!row) { last = null; setStatus(null); return; }
      let seen: string | null = null;
      try { seen = localStorage.getItem(ANNOUNCEMENT_SEEN); } catch { /* private window */ }
      const newest = row.newest_announcement;
      const announcement = !!newest && (!seen || Date.parse(newest) > Date.parse(seen));
      last = { count: (Number(row.unread) || 0) + (announcement ? 1 : 0) };
      setStatus(last);
    };
    load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(BELL_REFRESH, load);
    const timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(BELL_REFRESH, load);
    };
  }, [hidden, path]);

  if (hidden || !status) return null;
  const { count } = status;
  return (
    <Link href="/notifications" prefetch={false} className="sky-btn relative" data-testid="bell"
      aria-label={count > 0 ? `Notifications, ${count} new` : "Notifications"}>
      <BellIcon size={21} />
      {count > 0 && (
        <span aria-hidden data-testid="bell-count"
          className="absolute right-1 top-1 grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-full bg-ball px-1 text-[10px] font-bold leading-none text-white ring-2 ring-card">
          {badgeText(count)}
        </span>
      )}
    </Link>
  );
}
