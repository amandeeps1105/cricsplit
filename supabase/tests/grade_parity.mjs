// Generates random payment histories, grades them with the app's logic
// (src/lib/money/payScore.ts), and writes SQL that checks the database's
// pay_grade_calc() gives exactly the same grade, points and stats.
// Usage: node supabase/tests/grade_parity.mjs > grade_parity.sql
import { computePayGrade } from "../../src/lib/money/payScore.ts";

const CASES = Number(process.env.PARITY_CASES ?? 2000);
let seed = 20261108;
const rand = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const pick = (n) => Math.floor(rand() * n);
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const start = Date.parse("2026-01-01T00:00:00Z");
const lines = [];

for (let i = 0; i < CASES; i++) {
  // Unique whole-minute timestamps so ordering never depends on ties.
  const used = new Set();
  const when = (fromMin, spanMin) => {
    let t;
    do t = fromMin + pick(spanMin); while (used.has(t));
    used.add(t);
    return new Date(start + t * 60000);
  };
  const teams = ["t1", "t2", "t3"].slice(0, 1 + pick(3));
  const dues = [];
  const credits = [];
  for (const team of teams) {
    const n = pick(i % 5 === 0 ? 30 : 9);
    for (let k = 0; k < n; k++) {
      const at = when(k * 7 * 1440, 7 * 1440);
      const amount = (1 + pick(15)) * 5000;
      dues.push({ teamId: team, matchId: `${team}-m${k}`, finalizedAt: at, amountPaise: amount });
      const r = rand();
      if (r < 0.75) {
        // Paid after 0-40 days, sometimes in review, sometimes split in two.
        const delay = pick(r < 0.4 ? 3 * 1440 : 40 * 1440);
        const review = rand() < 0.15;
        if (rand() < 0.2) {
          credits.push({ teamId: team, at: when(at.getTime() / 60000 - start / 60000 + delay, 1440), amountPaise: Math.floor(amount / 2), inReview: review });
          credits.push({ teamId: team, at: when(at.getTime() / 60000 - start / 60000 + delay + 1440, 1440), amountPaise: amount - Math.floor(amount / 2), inReview: false });
        } else {
          credits.push({ teamId: team, at: when(at.getTime() / 60000 - start / 60000 + delay, 1440), amountPaise: amount, inReview: review });
        }
      }
      if (rand() < 0.05) credits.push({ teamId: team, at: when(at.getTime() / 60000 - start / 60000, 20 * 1440), amountPaise: -pick(3000) - 1 });
    }
  }
  const marks = Array.from({ length: rand() < 0.3 ? 1 + pick(3) : 0 }, () => when(0, 300 * 1440));
  const now = new Date(start + 320 * 1440 * 60000 + pick(1440) * 60000);

  const r = computePayGrade(dues, credits, now, marks);
  const expected = { g: r.grade, p: r.points, c: r.duesCount, o: r.onTimePct, a: r.avgDaysToPay };

  const jd = JSON.stringify(dues.map((d) => ({ team: d.teamId, match: d.matchId, at: d.finalizedAt.toISOString(), amount: d.amountPaise })));
  const jc = JSON.stringify(credits.map((c) => ({ team: c.teamId, at: c.at.toISOString(), amount: c.amountPaise, review: !!c.inReview })));
  const jm = JSON.stringify(marks.map((m) => m.toISOString()));
  lines.push(
    `select test.eq((select jsonb_build_object('g', v->>'grade', 'p', (v->>'points')::int, 'c', (v->>'dues_count')::int, 'o', (v->>'on_time_pct')::int, 'a', round((v->>'avg_days')::numeric, 1)) ` +
      `from (select public.pay_grade_calc(${q(jd)}::jsonb, ${q(jc)}::jsonb, ${q(jm)}::jsonb, ${q(now.toISOString())}::timestamptz) v) x), ` +
      `${q(JSON.stringify(expected))}::jsonb, 'grade parity case ${i}');`,
  );
}

process.stdout.write(lines.join("\n") + "\n\\echo 'grade parity: " + CASES + " cases match'\n");
