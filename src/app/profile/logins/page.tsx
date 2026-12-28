import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LockIcon, PhoneIcon } from "@/components/icons";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { myLogins } from "@/lib/server/sessions";
import { LogOutEverywhere } from "./LogOutEverywhere";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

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
  if (!me) mustAnswer();
  if (!me) redirect("/login");
  const logins = await myLogins(supabase);
  const others = logins.filter((l) => !l.this_one);

  mustAnswer();
  return (
    <PlainPage back="/profile" label="Your account" title="Your Logins">
      <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
        {logins.map((l, i) => (
          <li key={i} className="flex items-center gap-3 py-3.5">
            <span className="icon-tile">{l.kind === "app" ? <PhoneIcon size={20} /> : <LockIcon size={20} />}</span>
            <div className="min-w-0">
              <p className="break-words font-semibold">
                {l.kind === "app" ? "App" : l.kind === "web" ? "Browser" : "Login"}: {l.label}
                {l.this_one && <span className="font-normal text-muted"> (this one)</span>}
              </p>
              <p className="text-sm text-muted">
                Logged in {when.format(new Date(l.created_at))}. Last used {when.format(new Date(l.last_active_at))}.
              </p>
            </div>
          </li>
        ))}
        {logins.length === 0 && <li className="py-4 text-[15px] text-muted">No logins found.</li>}
      </Steady></ul>
      <PageNote>
        You can be logged in on one phone app and one browser at a time. Logging in somewhere new logs out the older one of the
        same kind, and we let you know about every new login by email and in Notifications.
      </PageNote>
      {others.length > 0 && (
        <div className="mt-5">
          <LogOutEverywhere others={others} />
        </div>
      )}
    </PlainPage>
  );
}
