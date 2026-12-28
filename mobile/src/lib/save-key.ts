import { useMemo, useRef } from "react";
import * as Crypto from "expo-crypto";
import { UNSURE_SAFE } from "@shared/errors";

/**
 * A form's own number, like the website's (src/components/useSaveKey.ts): if the connection drops, trying again with the same
 * number can't save a cost or a payment twice. A new one after every clear answer.
 */
export function useSaveKey() {
  const key = useRef<string | null>(null);
  return useMemo(() => ({
    now: () => (key.current ??= Crypto.randomUUID()),
    after: (r: { error?: string }) => { if (r.error !== UNSURE_SAFE) key.current = null; },
  }), []);
}
