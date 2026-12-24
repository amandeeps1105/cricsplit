"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { PhotoPage } from "@/components/PhotoPage";
import { ui } from "@/components/ui";

/** A page that failed to open (owner, 24 Dec 2026). The bottom bar stays, and Try Again loads the page afresh. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [trying, start] = useTransition();
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <PhotoPage photo="rope" label="Sorry about that" title="Something Went Wrong">
      <div role="alert">
        <p className="mb-5 mt-1 text-balance px-3.5 text-center text-base leading-relaxed text-muted">
          We&apos;ve been told about it. Try again, or go back to Home.
        </p>
      </div>
      <button type="button" className={ui.button} disabled={trying} onClick={() => start(() => { router.refresh(); reset(); })}>
        {trying ? "Loading…" : "Try again"}
      </button>
      <Link href="/dashboard" className={`${ui.buttonGhost} mt-2.5`}>Go to Home</Link>
    </PhotoPage>
  );
}
