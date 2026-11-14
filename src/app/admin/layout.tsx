import Link from "next/link";
import { notFound } from "next/navigation";
import { BackIcon } from "@/components/icons";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "./AdminNav";

type Check = { admin: boolean; fresh_until?: string | null; login_phone?: string | null };
const time = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

export const dynamic = "force-dynamic";

/**
 * Every /admin page: admins only, and only within 30 minutes of a fresh WhatsApp
 * code (the database checks both again for each request).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_check");
  const check = (data ?? { admin: false }) as Check;
  if (!check.admin) notFound();
  const open = Boolean(check.fresh_until);
  return (
    <>
      <header className="matchday text-white">
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center gap-1">
            <Link href="/profile" aria-label="Back to profile"
              className="-ml-2 grid h-10 w-10 place-items-center rounded-full transition hover:bg-white/15 active:bg-white/25">
              <BackIcon size={22} />
            </Link>
            <h1 className="font-display text-[1.75rem] font-extrabold leading-tight tracking-tight">Admin</h1>
          </div>
          <p className="text-sm text-white/75 sm:pl-9">
            {open ? <>Every player, team and match on CricSplit. Unlocked until {time(check.fresh_until!)}.</> : "Locked. Confirm it's you to open it."}
          </p>
          {open ? <AdminNav /> : <div className="h-4" />}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 pb-32 pt-5 sm:px-6">
        {open ? children : (
          <div className="mx-auto max-w-md space-y-3">
            <ConfirmItsYou phone={check.login_phone ?? null} title="Confirm it's you" next="/admin"
              codeLabel="Enter the code we just sent to open the admin pages" />
            <p className="px-1 text-xs text-muted">
              The admin pages can see every team, so they ask for a fresh code. It lasts 30 minutes.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
