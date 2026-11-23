import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNotificationLink } from "@/lib/notification-link";

export const dynamic = "force-dynamic";

/** Tapping a bell item: mark it read, then open what it's about. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let link: string | null = null;
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("open_notification", { p_id: id });
    link = typeof data === "string" ? data : null;
  }
  return NextResponse.redirect(new URL(safeNotificationLink(link), request.url), 303);
}
