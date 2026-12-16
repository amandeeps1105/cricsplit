"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/actions/result";

/**
 * After a successful save, refresh the page's data in the background.
 * The button finishes as soon as the save is done; the list catches up a
 * moment later without blocking anything (no frozen "Saving…").
 */
export function useRefreshOnOk(state: ActionResult) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  useEffect(() => {
    if (!state.ok && !state.gone) return;
    // Refresh once the save has fully settled.
    const t = setTimeout(() => startTransition(() => router.refresh()), 30);
    return () => clearTimeout(t);
  }, [state, router]);
}
