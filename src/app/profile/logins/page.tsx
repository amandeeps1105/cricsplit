import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { myLogins } from "@/lib/server/sessions";
import { LogOutEverywhere } from "./LogOutEverywhere";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your logins" };

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Where you're logged in (security round, group 2): one app and one browser at a
 * time, and, when there is another login, a button that ends it (this one stays).
 */
export default async function LoginsPage() {
  const supabase = await createClient();
  const { data: me } = await supabase.rpc("me");
  if (!me) redirect("/login");
  const logins = await myLogins(supabase);
  const others = logins.filter((l) => !l.this_one);

  return (
    <>
      <HeroHeader back="/profile" eyebrow="Your account" title="Your logins" />
      <main className={ui.pageHero}>
        <ul className={`${ui.card} relative z-10 -mt-20 divide-y divide-line`}>
          {logins.map((l, i) => (
            <li key={i} className="px-4 py-3.5">
              <p className="font-semibold">
                {l.kind === "app" ? "App" : l.kind === "web" ? "Browser" : "Login"}: {l.label}
                {l.this_one && <span className="font-normal text-muted"> (this one)</span>}
              </p>
              <p className="text-sm text-muted">
                Logged in {when.format(new Date(l.created_at))}. Last used {when.format(new Date(l.last_active_at))}.
              </p>
            </li>
          ))}
          {logins.length === 0 && <li className="px-4 py-3.5 text-sm text-muted">No logins found.</li>}
        </ul>
        <p className={`${ui.hint} mt-4`}>
          You can be logged in on one phone app and one browser at a time. Logging in somewhere new logs out the older one of the
          same kind, and we let you know about every new login by email and in Notifications.
        </p>
        {others.length > 0 && (
          <div className="mt-5">
            <LogOutEverywhere others={others} />
          </div>
        )}
      </main>
    </>
  );
}
