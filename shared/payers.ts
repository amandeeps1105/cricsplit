/**
 * "Who paid for it?" on a cost (owner, 29 Dec 2026). The players of the match, then the captain and treasurer if they aren't playing
 * (they may still have paid), then whoever is saved on the cost already. The form starts on the person adding the cost only when he
 * plays; otherwise it asks. It used to start on a captain who wasn't in the list: the first player was shown, and the captain saved.
 */
export interface Payer { id: string; name: string }

export function payersFor({ playing, managers, me, saved }: {
  playing: Payer[]; managers: { captain: Payer; treasurer: Payer | null }; me: string | null; saved: Payer | null;
}): { payers: Payer[]; start: string } {
  const payers = playing.map(({ id, name }) => ({ id, name }));
  const add = (p: Payer | null, note: string) => {
    if (p && !payers.some((x) => x.id === p.id)) payers.push({ id: p.id, name: `${p.name} (${note})` });
  };
  add(managers.captain, "captain, not playing");
  add(managers.treasurer, "treasurer, not playing");
  add(saved, "not playing");
  return { payers, start: saved?.id ?? (playing.some((p) => p.id === me) ? me! : "") };
}
