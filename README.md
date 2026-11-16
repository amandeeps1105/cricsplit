# CricSplit

CricSplit splits cricket match costs among the players who played, and chases dues so the captain doesn't have to.

- **Full spec:** [docs/SPEC.md](docs/SPEC.md)
- **What's built and what's next:** [docs/ROADMAP.md](docs/ROADMAP.md)
- **App name and domain:** [src/config/app.ts](src/config/app.ts)

## Project layout

| Path | What's there |
|---|---|
| `src/lib/money/split.ts` | Expense splitting and rupee helpers |
| `src/lib/money/balance.ts` | How a player's balance is worked out (reference copy; the database must match it) |
| `src/lib/money/payScore.ts` | Form (A+ to E): labels, and the reference calculation the database is tested against |
| `supabase/migrations/` | Database tables, permission rules, and all actions |
| `supabase/tests/` | Database tests for permissions and money flows |

## Running locally

```bash
npm install
cp .env.example .env.local   # fill in your Supabase keys
npm run dev
```

## Tests

```bash
npm test                     # splitting, balances, Form
npm run typecheck

# Database tests need a local Postgres 15+ (they create and drop a temporary database):
PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run db:test
```

## Applying the database to Supabase

Open the Supabase dashboard, go to **SQL Editor**, and run each file in `supabase/migrations/` in order. Alternatively, run `supabase db push` with the Supabase CLI.
