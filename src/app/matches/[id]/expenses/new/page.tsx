import type { Metadata } from "next";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { ExpenseEditor } from "../ExpenseEditor";
import { loadEditor } from "../load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add cost" };

export default async function NewExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { team, players, initial, treasurerId } = await loadEditor(id, null);
  return (
    <>
      <TopBar back={`/matches/${id}`} title="Add a cost" />
      <main className={ui.page}>
        <ExpenseEditor matchId={id} teamId={team.id} treasurerId={treasurerId} players={players} initial={initial} />
      </main>
    </>
  );
}
