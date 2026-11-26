import Link from "next/link";
import { HeaderBell } from "@/components/HeaderBell";
import { notFound } from "next/navigation";
import { BackIcon } from "@/components/icons";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { EmailCodeCheck } from "@/components/EmailCodeCheck";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "./AdminNav";

type Check = { admin: boolean; fresh_until?: string | null; login_phone?: string | null; email_ok?: boolean; email?: string | null };
const time = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

export const dynamic = "force-dynamic";

/**
 * Every /admin page: admins only, only within 30 minutes of a fresh WhatsApp
 * code, and only after this login's email code (security round, group 2). The
 * database checks all three again for each request.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_check");
  const check = (data ?? { admin: false }) as Check;
  if (!check.admin) notFound();
  const fresh = Boolean(check.fresh_until);
  const open = fresh && check.email_ok === true;
  return (
    <>
      <header className="sky">
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center gap-1">
            <Link href="/profile" aria-label="Back to profile"
              className="sky-btn -ml-1 mr-2">
              <BackIcon size={22} />
            </Link>
            <h1 className="font-display text-[1.9rem] font-semibold leading-tight tracking-tight">Admin</h1>
            <span className="ml-auto"><HeaderBell /></span>
          </div>
          <p className="mt-1 text-sm text-ink/70">
            {open ? <>Every player, team and match on CricSplit. Unlocked until {time(check.fresh_until!)}.</> : "Locked. Confirm it's you to open it."}
          </p>
          {open ? <AdminNav /> : <div className="h-4" />}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 pb-32 pt-5 sm:px-6">
        {open ? children : fresh ? (
          <div className="mx-auto max-w-md space-y-3">
            <EmailCodeCheck email={check.email ?? null} title="One more step: your email"
              intro="Each new admin login also needs a code sent to your email, so a lost phone alone can't open the admin pages." />
          </div>
        ) : (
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
