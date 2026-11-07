import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { deleteExpense } from "@/lib/actions/matches";
import { ExpenseEditor } from "../ExpenseEditor";
import { loadEditor } from "../load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit cost" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string; expenseId: string }> }) {
  const { id, expenseId } = await params;
  const { match, team, players, initial, treasurerId } = await loadEditor(id, expenseId);
  return (
    <>
      <TopBar back={`/matches/${id}`} title="Edit cost" />
      <main className={ui.page}>
        {match.status === "finalized" && (
          <p className="mb-4 rounded-xl border border-[#efd98f] bg-[#fdf6e0] px-4 py-3 text-sm text-[#5c3f0a]">
            This match is finalized. Changes update everyone's dues straight away and are recorded in the history.
          </p>
        )}
        <ExpenseEditor matchId={id} teamId={team.id} treasurerId={treasurerId} players={players} initial={initial} />
        <ActionForm action={deleteExpense} className="mt-6 flex justify-center">
          <input type="hidden" name="match" value={id} />
          <input type="hidden" name="expense" value={expenseId} />
          <ConfirmSubmit label="Delete this cost" confirmLabel="Delete" question="Shares are removed too."
            className="text-sm font-semibold text-ball underline-offset-2 hover:underline" />
        </ActionForm>
      </main>
    </>
  );
}
