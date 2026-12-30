"use client";

import { RopePage } from "@/components/Ground";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BackLink } from "@/components/BackButton";
import { GlassTabs } from "@/components/GlassTabs";
import { COLUMN, GroundHead, PHOTO_LABEL, PHOTO_TITLE } from "@/components/GroundHead";
import { PageMain, Steady } from "@/components/Steady";

const TABS = [{ id: "reports", label: "Reports" }, { id: "team-requests", label: "Requests" }, { id: "logins", label: "Logins" }];

/** Admin's inbox: Reports, Team requests and Logins are three pages behind three tabs. Each loads only its own list. */
export function InboxFrame({ tab, children }: { tab: "reports" | "team-requests" | "logins"; children: React.ReactNode }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string>(tab);
  const [loading, start] = useTransition();
  return (
    <RopePage>
      <GroundHead start={<BackLink href="/admin" className="sky-btn" />} bell={false} space={[0, 0]}>
        <p className={`${PHOTO_LABEL} pt-3.5`}>Things to answer</p>
        <h1 className={PHOTO_TITLE}>Inbox</h1>
      </GroundHead>
      <PageMain className={`${COLUMN} pt-4`}>
        <GlassTabs label="Inbox" options={TABS} value={picked} className="mb-4"
          onPick={(id) => { if (id === picked) return; setPicked(id); start(() => router.replace(`/admin/${id}`)); }} />
        <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} aria-busy={loading}
          className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
          <Steady>{children}</Steady>
        </section>
      </PageMain>
    </RopePage>
  );
}
