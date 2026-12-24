/**
 * The name under a player's face (New Match, Add a Cost): the first name, "Rahul S." when two share it, and the full name
 * when that is still the same for both (owner, 24 Dec 2026). By player id.
 */
export function shortNames(players: { id: string; name: string }[]): Map<string, string> {
  const words = (name: string) => name.trim().split(/\s+/);
  const first = (name: string) => words(name)[0];
  const initialed = (name: string) => {
    const w = words(name);
    return w.length > 1 ? `${w[0]} ${w[w.length - 1][0].toUpperCase()}.` : w[0];
  };
  const count = (label: (name: string) => string) => {
    const seen = new Map<string, number>();
    for (const p of players) { const k = label(p.name).toLowerCase(); seen.set(k, (seen.get(k) ?? 0) + 1); }
    return (name: string) => seen.get(label(name).toLowerCase()) === 1;
  };
  const oneFirst = count(first), oneInitialed = count(initialed);
  return new Map(players.map((p) => [p.id,
    oneFirst(p.name) ? first(p.name) : oneInitialed(p.name) ? initialed(p.name) : p.name.trim()]));
}
