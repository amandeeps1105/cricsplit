import "server-only";
import { createClient } from "@/lib/supabase/server";

/** How a "confirm your new number" link stands. Looking at it changes nothing. */
export async function changeState(token: string, done?: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("preview_contact_change", { p_token: token });
  const p = (data ?? { status: "invalid" }) as { status: "waiting" | "confirmed" | "used" | "expired" | "invalid"; target?: string };
  const status = done === "confirmed" || p.status === "confirmed" ? "confirmed" : p.status;
  const title = status === "waiting" ? "Change Your CricSplit Number?" : status === "confirmed" ? "Confirmed"
    : status === "used" ? "This Number Change Is Already Done" : status === "expired" ? "This Link Has Expired" : "This Link Didn't Work";
  return { status, title, ending: p.target?.slice(-4) };
}
