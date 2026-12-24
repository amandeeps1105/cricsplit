"use client";

import { useActionState, useEffect, useState } from "react";
import { ConfirmSubmit, FormError, SubmitButton } from "@/components/forms";
import { SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { closeTeam, deleteTeam, reopenTeam } from "@/lib/actions/teams";
import type { ActionResult } from "@/lib/actions/result";
import { useRefreshOnOk } from "@/components/useRefreshOnOk";

/**
 * Close, reopen or delete the team. Switches straight away when the action
 * succeeds (no waiting for the page to refresh), and each state has its own
 * form so a message from one never shows on the other.
 */
export function TeamLifecyclePanel({
  teamId,
  teamName,
  closed: closedAtLoad,
  canDelete,
  blockers,
}: {
  teamId: string;
  teamName: string;
  closed: boolean;
  canDelete: boolean;
  blockers: string[];
}) {
  const [closed, setClosed] = useState(closedAtLoad);
  const [notice, setNotice] = useState<string | null>(null);
  // If the page data changes (e.g. after a refresh), follow it.
  useEffect(() => setClosed(closedAtLoad), [closedAtLoad]);

  const [closeState, closeAction] = useActionState(async (prev: ActionResult, form: FormData) => {
    setNotice(null);
    const res = await closeTeam(prev, form);
    if (res.ok) {
      setClosed(true);
      setNotice("Team closed. It's now under Teams > Closed teams.");
    }
    return res;
  }, {});
  const [reopenState, reopenAction] = useActionState(async (prev: ActionResult, form: FormData) => {
    setNotice(null);
    const res = await reopenTeam(prev, form);
    if (res.ok) {
      setClosed(false);
      setNotice("Team reopened. You can add matches and players again.");
    }
    return res;
  }, {});
  const [deleteState, deleteAction] = useActionState(deleteTeam, {});
  // The rest of the page (add player, captain controls) follows in the background.
  useRefreshOnOk(closeState);
  useRefreshOnOk(reopenState);

  const title = closed ? "Closed team" : canDelete ? "Delete team" : "Close team";
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <div className={`${ui.card} space-y-3 px-[1.125rem] py-4`}>
        {closed ? (
          <form key="reopen" action={reopenAction} className="space-y-3">
            <input type="hidden" name="team" value={teamId} />
            <p className="text-[15px] text-muted">{teamName} is closed. Reopen it to add matches and players again.</p>
            <SubmitButton className={ui.buttonSmallPrimary} pending="Reopening…">Reopen team</SubmitButton>
            <FormError message={reopenState.error} />
          </form>
        ) : canDelete ? (
          <form key="delete" action={deleteAction} className="space-y-3">
            <input type="hidden" name="team" value={teamId} />
            <p className="text-[15px] text-muted">
              No matches have been finalized and no money has moved, so you can delete {teamName} completely. Players are removed from it
              and draft matches are deleted.
            </p>
            <ConfirmSubmit label="Delete team" confirmLabel="Delete for good" question="This can't be undone." />
            <FormError message={deleteState.error} />
          </form>
        ) : (
          <form key="close" action={closeAction} className="space-y-3">
            <input type="hidden" name="team" value={teamId} />
            <p className="text-[15px] text-muted">
              {teamName} has match and payment history, so it can&apos;t be deleted: everyone&apos;s Form depends on it. Once everyone is
              settled you can close it. It moves to Closed teams, history stays, and no new matches can be added.
            </p>
            {blockers.length > 0 ? (
              <div className="rounded-2xl bg-wash px-3 py-2.5 text-sm">
                <p className="font-semibold">Before you can close it:</p>
                <ul className="mt-1 list-disc pl-5 text-muted">
                  {blockers.map((b) => <li key={b}>{b}</li>)}
                </ul>
              </div>
            ) : (
              <ConfirmSubmit label="Close team" confirmLabel="Close team" question="You can reopen it later." />
            )}
            <FormError message={closeState.error} />
          </form>
        )}
        {notice && (
          <p className="rounded-2xl bg-turf px-3.5 py-2.5 text-sm text-pitch" role="status">{notice}</p>
        )}
      </div>
    </>
  );
}
