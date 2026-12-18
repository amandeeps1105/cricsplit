// Generates random split cases, works them out with the app's split logic
// (shared/money/split.ts), and writes SQL that checks the database's
// compute_split() gives exactly the same shares, or fails in the same cases.
// Usage: node supabase/tests/split_parity.mjs > parity.sql
import { randomUUID } from "node:crypto";
import { allocate } from "../../shared/money/split.ts";
import { byPlayerOrder } from "../../shared/player-order.ts";

const CASES = Number(process.env.PARITY_CASES ?? 3000);

let seed = 20261108;
const rand = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const pick = (n) => Math.floor(rand() * n);

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const lines = [];

for (let i = 0; i < CASES; i++) {
  const n = 1 + pick(14);
  const ids = Array.from({ length: n }, () => randomUUID());
  // Mostly realistic bills, some tiny ones, some with paise.
  const amount =
    i % 10 === 0 ? 1 + pick(3000) : (100 + pick(20000)) * 100 + (i % 7 === 0 ? pick(100) : 0);

  const sharers = ids.map((playerId) => {
    const r = rand();
    if (r < 0.12) return { playerId, adjustment: { type: "waived" } };
    if (r < 0.22) return { playerId, adjustment: { type: "fixed", amountPaise: pick(Math.max(1, Math.floor(amount / 3))) } };
    return { playerId };
  });
  const absorbers = [rand() < 0.7 ? ids[pick(n)] : null, rand() < 0.5 ? ids[pick(n)] : null];

  const sqlSharers = JSON.stringify(
    sharers.map((s) => ({
      player_id: s.playerId,
      mode: s.adjustment ? s.adjustment.type : "normal",
      fixed_paise: s.adjustment?.type === "fixed" ? s.adjustment.amountPaise : null,
    })),
  );
  const sqlAbsorbers = `array[${absorbers.map((a) => (a ? q(a) : "null")).join(",")}]::uuid[]`;
  const call = `public.compute_split(${amount}, ${q(sqlSharers)}::jsonb, ${sqlAbsorbers})`;

  let expected;
  try {
    expected = allocate(amount, sharers, absorbers);
  } catch {
    lines.push(`select test.expect_error(${q(`select * from ${call}`)}, '.');`);
    continue;
  }
  const exp = JSON.stringify(
    Object.fromEntries(expected.map((s) => [s.playerId, s.amountPaise])),
  );
  lines.push(
    `select test.eq((select jsonb_object_agg(player_id, amount_paise) from ${call}), ${q(exp)}::jsonb, 'parity case ${i}');`,
  );
}

// The player-list order: the database's name_key() order against byPlayerOrder, on awkward names.
const NAMES = ["Arjun Das", "arjun das", "ARJUN DAS", "Arjun", "Arjun  Das", "Arjun-Das", "Arjun.D", "Ali Khan", "Alia", "Élan", "elan", "Zaheer",
  "Öz", "İnci", "अर्जुन", "ਅਮਨ", "O'Brien", "Obrien", "_x", "[x]", "Player 2", "Player 10", "🏏 Sam", "\uff21min", "Straße", "STRASSE", "Same Name", "Same Name", "Same Name"];
const people = NAMES.map((name) => ({ id: randomUUID(), name }));
const rows = people.map((p) => `(${q(p.id)}::uuid, ${q(p.name)})`).join(",");
lines.push(
  `select test.eq((select jsonb_agg(v.id order by public.name_key(v.name) collate "C", v.id) from (values ${rows}) v(id, name)), ` +
    `${q(JSON.stringify([...people].sort(byPlayerOrder).map((p) => p.id)))}::jsonb, 'player-list order');`,
);

process.stdout.write(lines.join("\n") + "\n\\echo 'split parity: " + CASES + " cases match'\n");
