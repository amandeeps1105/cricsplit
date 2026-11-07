import Link from "next/link";
import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";
import { safeNext } from "@/lib/auth/redirect";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className={ui.page}>
      <div className={`${ui.shell} space-y-6`}>
        <Brand />
        <div className="space-y-1">
          <h1 className={ui.h1}>Log in</h1>
          <p className={ui.hint}>No password needed. Your captain may have already added you; use the same number.</p>
        </div>
        <LoginForm next={safeNext(next)} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
        <p className={ui.hint}>
          By continuing you agree to how we handle your data, explained in our{" "}
          <Link href="/privacy" className={ui.link}>
            privacy notice
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
