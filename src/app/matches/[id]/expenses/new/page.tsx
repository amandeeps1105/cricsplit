import type { Metadata } from "next";
import { HeroHeader } from "@/components/kit";
import { ui } from "@/components/ui";
import { ExpenseEditor } from "../ExpenseEditor";
import { loadEditor } from "../load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add cost" };

export default async function NewExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { team, players, initial, roundingTo } = await loadEditor(id, null);
  return (
    <>
      <HeroHeader back={`/matches/${id}`} eyebrow={team.name} title="Add a cost" tall={false} />
      <main className={`${ui.page} pt-2`}>
        <ExpenseEditor matchId={id} teamId={team.id} roundingTo={roundingTo} players={players} initial={initial} />
      </main>
    </>
  );
}
