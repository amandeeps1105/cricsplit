"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "../lib/supabase/client";
import { APP } from "../config/app";

/** Signed-out and sign-in screens: no strip (and no database call). */
const HIDDEN = [/^\/$/, /^\/login/, /^\/auth\//, /^\/check\//, /^\/bot-check/, /^\/privacy/, /^\/terms/, /^\/licences/];

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * Security round 3a: while the admin has put this account on hold (14 days), a strip at the top
 * of every page says until when, what still works, and how to appeal. Checked when the app opens
 * and when it comes back to the foreground. The database enforces the hold; this only explains it.
 */
export function HoldStrip() {
  const path = usePathname();
  const hidden = HIDDEN.some((r) => r.test(path));
  const [until, setUntil] = useState<string | null>(null);

  useEffect(() => {
    if (hidden) return;
    let live = true;
    const supabase = createClient();
    const load = async () => {
      const { data, error } = await supabase.rpc("my_standing");
      if (!live || error) return;
      const row = ((data ?? []) as { state: string; until: string }[])[0];
      setUntil(row?.state === "held" ? row.until : null);
    };
    load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { live = false; document.removeEventListener("visibilitychange", onVisible); };
  }, [hidden]);

  if (hidden || !until) return null;
  return (
    <div role="status" data-testid="hold-strip" className="relative z-30 bg-ball-soft px-3 py-1.5 text-center text-xs font-semibold text-owe">
      Your account is on hold until {dayFmt.format(new Date(until))}. You can still see your teams and pay what you owe.
      To appeal, email{" "}
      <a href={`mailto:${APP.supportEmail}`} className="underline">{APP.supportEmail}</a>.
    </div>
  );
}
