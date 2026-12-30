"use client";

import { RopePage } from "@/components/Ground";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { GlassTabs } from "@/components/GlassTabs";
import { COLUMN, GroundHead, PHOTO_TITLE } from "@/components/GroundHead";
import { PageMain, Steady } from "@/components/Steady";

const TABS = [{ id: "notifications", label: "Notifications" }, { id: "activity", label: "Activity" }];

/**
 * "Updates": Notifications and Activity as two tabs. Each is its own page and loads only its own list; a tab swaps the
 * page in place, so Back still goes to the screen before Updates.
 */
export function UpdatesFrame({ tab, back = "/dashboard", action, children }: {
  tab: "notifications" | "activity"; back?: string; action?: React.ReactNode; children: React.ReactNode;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<string>(tab);
  const [loading, start] = useTransition();
  return (
    <RopePage>
      <GroundHead start={<BackButton fallback={back} />} bell={false} actions={action} space={[0, 0]}>
        <h1 className={`${PHOTO_TITLE} pt-3.5`}>Updates</h1>
      </GroundHead>
      <PageMain className={`${COLUMN} pt-4`}>
        <GlassTabs label="Updates" options={TABS} value={picked} className="mb-4"
          onPick={(id) => { if (id === picked) return; setPicked(id); start(() => router.replace(`/${id}`)); }} />
        <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} aria-busy={loading}
          className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
          <Steady>{children}</Steady>
        </section>
      </PageMain>
    </RopePage>
  );
}
