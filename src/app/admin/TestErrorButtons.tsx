"use client";

import { useState } from "react";
import { ui } from "@/components/ui";
import { adminTestError } from "@/lib/actions/admin";

/** Admin tool: send one harmless test error from the browser and one from the server, to check error alerts work. */
export function TestErrorButtons() {
  const [sent, setSent] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={`${ui.buttonSmall} flex-1`}
        onClick={() => {
          setSent("Browser test error sent. Check Sentry in a minute.");
          setTimeout(() => {
            throw new Error("CricSplit test error from the browser (sent by the admin, safe to ignore)");
          });
        }}>
        Test from browser
      </button>
      <button type="button" className={`${ui.buttonSmall} flex-1`}
        onClick={async () => {
          setSent("Server test error sent. Check Sentry in a minute.");
          try { await adminTestError(); } catch {}
        }}>
        Test from server
      </button>
      {sent && <p role="status" className="w-full text-sm text-pitch">{sent}</p>}
    </div>
  );
}
