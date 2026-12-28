import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PhotoPage } from "@/components/PhotoPage";
import { PageNote } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { EmailCodeCheck } from "@/components/EmailCodeCheck";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../dashboard/actions";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm it's you" };

/**
 * A number unused for over 6 months: numbers get passed on to new people, so
 * before anything else the account's own email confirms it's the same person.
 */
export default async function EmailCheckPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_email_check");
  const check = (data ?? {}) as { needed?: string | null; email?: string | null };
  if (check.needed !== "dormant") redirect("/dashboard");

  mustAnswer();
  return (
    <PhotoPage photo="aerial-low" label="Welcome back" title="Confirm It's You">
      <p className="mb-4 px-1.5 text-[15px] leading-relaxed text-muted">
        This number hasn&apos;t been used on CricSplit for over 6 months. Mobile numbers are sometimes passed on to someone
        new, so we&apos;re checking it&apos;s still you before showing your teams and money.
      </p>
      <EmailCodeCheck email={check.email ?? null} title="Check your email" done="/dashboard"
        intro="Enter the code we send to the email saved on this account." />
      <PageNote>
        Can&apos;t open that email, or got this number recently? Email{" "}
        <a href={`mailto:${APP.supportEmail}`} className={`${ui.link} normal-case`}>{APP.supportEmail}</a> and we&apos;ll sort it out.
      </PageNote>
      <form action={signOut} className="mt-5">
        <button type="submit" className={ui.buttonGhost}>Log out</button>
      </form>
    </PhotoPage>
  );
}
