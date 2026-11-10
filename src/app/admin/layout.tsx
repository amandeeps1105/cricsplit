import Link from "next/link";
import { notFound } from "next/navigation";
import { BackIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "./AdminNav";

export const dynamic = "force-dynamic";

/** Every /admin page: admins only (the database checks again for each request). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) notFound();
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
          <p className="text-sm text-white/75 sm:pl-9">Every player, team and match on CricSplit.</p>
          <AdminNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 pb-32 pt-5 sm:px-6">{children}</main>
    </>
  );
}
