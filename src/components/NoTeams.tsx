"use client";

import Link from "next/link";
import { EmptyState } from "./kit";
import { ui } from "./ui";

/** Drawn here from plain words, like HeadLink (React #418). Home and Teams before the first team (owner, 28 Dec 2026): the one button a new captain needs, and what a player waits for. */
export function NoTeams({ create, ask }: { create: boolean; ask: boolean }) {
  return (
    <EmptyState title="No teams yet">
      Playing for a team? It shows up here once your captain adds your number, or lets you in from a join link.
      {(create || ask) && (
        <Link href="/teams/new" className={`${ui.button} mt-5 !normal-case`}>{ask ? "Start a Team" : "Start a New Team"}</Link>
      )}
    </EmptyState>
  );
}
