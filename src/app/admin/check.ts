import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type AdminCheck = { admin: boolean; fresh_until?: string | null; login_phone?: string | null; email_ok?: boolean; email?: string | null };

/** Is this the admin, and is Admin unlocked? Asked once per page (the layout and the Overview both need it). */
export const adminCheck = cache(async (): Promise<AdminCheck> => {
  const { data } = await (await createClient()).rpc("admin_check");
  return (data ?? { admin: false }) as AdminCheck;
});
