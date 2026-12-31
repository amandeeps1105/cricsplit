import type { Metadata } from "next";
import { LoginForm } from "@/app/login/LoginForm";
import { LoginLegal } from "@/app/login/LoginLegal";
import { googleProblem, LoginNotes, purpose, type LoginQuery } from "@/app/login/parts";
import { Split } from "@/components/site/SiteShell";
import { safeNext } from "@/lib/auth/redirect";
import { mustAnswer } from "@/lib/server/answered";

export const metadata: Metadata = { title: "Log in" };

/** The app's own login form and messages; only what stands around them is different. */
export default async function SiteLoginPage({ searchParams }: { searchParams: Promise<LoginQuery> }) {
  const { next, deleted, failed, ended } = await searchParams;
  const googleFailed = await googleProblem(failed);
  const why = purpose(next);
  mustAnswer();
  return (
    <Split kind="login">
      <h1>{why ?? "Log In"}</h1>
      <p className="sub">{why ? "No password needed. You'll go straight back to it." : "No password needed."}</p>
      <div className="notes"><LoginNotes googleFailed={googleFailed} ended={ended} deleted={deleted} /></div>
      <LoginForm next={safeNext(next)} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
      <LoginLegal />
    </Split>
  );
}
