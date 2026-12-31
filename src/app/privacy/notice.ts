import "server-only";
import { privacyNow } from "@shared/legal";
import { createClient } from "@/lib/supabase/server";

/** The notice as it stands today: one line depends on an admin switch (captains and treasurers seeing "Last seen"). */
export async function noticeNow() {
  let shared = false;
  try {
    const { data } = await (await createClient()).rpc("last_seen_shared");
    shared = data === true;
  } catch {
    /* the notice without that line */
  }
  return privacyNow(shared);
}
