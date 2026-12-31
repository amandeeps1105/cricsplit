import { Steady } from "@/components/Steady";
import type { Metadata } from "next";
import { BackLink } from "@/components/BackButton";
import { Ground, GroundSheet } from "@/components/Ground";
import { GroundPreload } from "@/components/GroundPreload";
import { safeNext } from "@/lib/auth/redirect";
import { LoginForm } from "./LoginForm";
import { LoginLegal } from "./LoginLegal";
import { googleProblem, LoginNotes, purpose, type LoginQuery } from "./parts";
import { mustAnswer } from "@/lib/server/answered";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<LoginQuery> }) {
  const { next, deleted, failed, ended } = await searchParams;
  const googleFailed = await googleProblem(failed);
  const why = purpose(next);
  mustAnswer();
  return (
    <>
    <GroundPreload photo="aerial" />
    <Ground photo="aerial" height={153.85} room={83} top={<>
      <header className="mx-auto w-full max-w-lg px-4 pt-[max(1.125rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-h-[2.875rem] items-center"><BackLink href="/" className="sky-btn" /></div>
        <div className="px-1.5 pt-3.5">
          <h1 className="break-words font-display text-[min(2.625rem,11.5cqw)] font-medium leading-[1.08] !tracking-[-0.045em]">{why ?? "Log In"}</h1>
          <p className="mt-1.5 text-[17px] font-medium leading-snug text-ink/85">{why ? "No password needed. You'll go straight back to it." : "No password needed."}</p>
        </div>
      </header>
      <div aria-hidden className="h-[calc(var(--u)*92-190px)] shrink-0" />
      </>}>
      <GroundSheet>
        <main className="mx-auto w-full max-w-lg px-4 pb-14 sm:px-6"><Steady>
          <LoginNotes googleFailed={googleFailed} ended={ended} deleted={deleted} />
          <LoginForm next={safeNext(next)} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
          <LoginLegal />
        </Steady></main>
      </GroundSheet>
    </Ground>
    </>
  );
}
