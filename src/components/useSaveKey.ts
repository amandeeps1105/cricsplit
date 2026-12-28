"use client";

import { useMemo, useRef } from "react";

/**
 * A form's own number (save_key; 28 Dec 2026). The database keeps it with what was saved: the same number again gets the first
 * save back instead of a second one. Kept while we don't know if a save went through; a new one after every clear answer.
 */
export function useSaveKey() {
  const key = useRef<string | null>(null);
  return useMemo(() => ({
    now: () => (key.current ??= crypto.randomUUID()),
    renew: () => { key.current = null; },
  }), []);
}
