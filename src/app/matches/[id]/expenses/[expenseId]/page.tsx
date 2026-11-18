import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { deleteExpense } from "@/lib/actions/matches";
import { ExpenseEditor } from "../ExpenseEditor";
import { loadEditor } from "../load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit cost" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string; expenseId: string }> }) {
  const { id, expenseId } = await params;
  const { match, team, players, initial, roundingTo } = await loadEditor(id, expenseId);
  return (
    <>
      <HeroHeader back={`/matches/${id}`} eyebrow={team.name} title="Edit cost" tall={false} />
      <main className={`${ui.page} pt-2`}>
        {match.status === "finalized" && (
          <p className="mb-4 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            This match is finalized. Changes update everyone's dues straight away and are recorded in the history.
          </p>
        )}
        <ExpenseEditor matchId={id} teamId={team.id} roundingTo={roundingTo} players={players} initial={initial} />
        <ActionForm action={deleteExpense} className="mt-6 flex justify-center">
          <input type="hidden" name="match" value={id} />
          <input type="hidden" name="expense" value={expenseId} />
          <ConfirmSubmit label="Delete this cost" confirmLabel="Delete" question="Shares are removed too."
            className="text-sm font-semibold text-owe underline-offset-2 hover:underline" />
        </ActionForm>
      </main>
    </>
  );
}
