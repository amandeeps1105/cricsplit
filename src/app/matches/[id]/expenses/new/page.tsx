import type { Metadata } from "next";
import { CostPage } from "../CostPage";
import { ExpenseEditor } from "../ExpenseEditor";
import { loadEditor } from "../load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add cost" };

export default async function NewExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { team, players, payers, initial, roundingTo } = await loadEditor(id, null);
  return (
    <CostPage back={`/matches/${id}`} team={team.name} title="Add a Cost">
        <ExpenseEditor matchId={id} teamId={team.id} roundingTo={roundingTo} players={players} payers={payers} initial={initial} />
    </CostPage>
  );
}
