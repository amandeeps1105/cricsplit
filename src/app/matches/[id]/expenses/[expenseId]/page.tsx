import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { deleteExpense } from "@/lib/actions/matches";
import { CostPage } from "../CostPage";
import { ExpenseEditor } from "../ExpenseEditor";
import { loadEditor } from "../load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit cost" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string; expenseId: string }> }) {
  const { id, expenseId } = await params;
  const { match, team, players, payers, initial, roundingTo } = await loadEditor(id, expenseId);
  return (
    <CostPage back={`/matches/${id}`} team={team.name} title="Edit Cost">
        {match.status === "finalized" && (
          <p className="mb-5 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            This match is finalized. Changes update everyone's dues straight away and are recorded in the history.
          </p>
        )}
        <ExpenseEditor matchId={id} teamId={team.id} roundingTo={roundingTo} players={players} payers={payers} initial={initial} />
        <ActionForm action={deleteExpense} className="mb-3 mt-3 flex justify-center">
          <input type="hidden" name="match" value={id} />
          <input type="hidden" name="expense" value={expenseId} />
          <ConfirmSubmit label="Delete this cost" confirmLabel="Delete" question="Shares are removed too."
            className="min-h-11 px-3 text-[15px] font-semibold text-owe underline decoration-owe/30 underline-offset-4" />
        </ActionForm>
    </CostPage>
  );
}
