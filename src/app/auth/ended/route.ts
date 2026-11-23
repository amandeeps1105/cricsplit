import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * This browser's login was ended elsewhere (e.g. after a number or email change,
 * which logs out every other login). Its token can still look valid for up to an
 * hour, so clear it here and go to the login page with a short explanation.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return NextResponse.redirect(new URL("/login?ended=1", request.url));
}
