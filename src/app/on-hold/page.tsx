import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeroCard, HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { signOut } from "../dashboard/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account on hold" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** Shown to a number that left a debt a team gave up on in the last 6 months. */
export default async function OnHoldPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_hold");
  const hold = (Array.isArray(data) ? data[0] : null) as { on_hold_until: string; amount_paise: number; teams: string | null } | null;
  if (!hold) redirect("/dashboard");

  return (
    <>
      <HeroHeader eyebrow="Account on hold" title="You can't use CricSplit yet" />
      <main className={ui.pageHero}>
        <HeroCard>
          <p className="text-sm text-muted">Unpaid, written off by {hold.teams ?? "a team"}</p>
          <p className="numerals text-[2.4rem] font-extrabold leading-tight text-owe">{formatRupees(Number(hold.amount_paise))}</p>
          <p className="mt-3 text-sm">
            When you left, this money was still owed and the team gave up on it. So this number is on hold until{" "}
            <strong>{dateFmt.format(new Date(hold.on_hold_until))}</strong>.
          </p>
          <p className="mt-3 text-sm">
            <strong>Want to use CricSplit sooner?</strong> Pay {hold.teams ?? "the team"} directly and ask the captain or treasurer to mark it as paid.
            The hold lifts straight away.
          </p>
          <p className={`${ui.hint} mt-3`}>
            Think this is a mistake? Email <a href={`mailto:${APP.supportEmail}`} className={`${ui.link} normal-case`}>{APP.supportEmail}</a>.
          </p>
          <form action={signOut} className="mt-5">
            <button className={ui.buttonGhost}>Log out</button>
          </form>
        </HeroCard>
      </main>
    </>
  );
}
