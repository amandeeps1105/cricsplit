# Browser tests

Automated tests that use CricSplit the way people do: on a phone-sized screen, as a
player, captain, treasurer and admin. They run against a private copy of the app with
made-up people and teams, never against cricsplit.com.

## Run them

Needs Postgres 16 (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`), `psql`, Node 22 and a
[PostgREST](https://github.com/PostgREST/postgrest/releases) binary (`POSTGREST_BIN` or on `PATH`).

```bash
npm run e2e:up     # fresh database + test data, builds and starts the app on :3100
npm run e2e        # all browser tests
npm run e2e:slow   # the same on a slow mobile connection (1.5 s per page and button)
npx playwright test --repeat-each=10 e2e/tests/04-payments.spec.ts   # hammer one area
npm run e2e:down   # stop everything
node e2e/load/load.mjs   # load test: many players paying at once (uses fresh made-up teams)
```

GitHub runs all of this on every push (`.github/workflows/tests.yml`).

## What every test checks automatically

- No button is left stuck on "Working…", "Saving…" and so on.
- No page crashes, logs an error, or gets a server error.

## The test copy

- `stack/up.sh`: fresh database with every migration and `stack/seed.sql`, then PostgREST,
  then `stack/gateway.cjs` (stands in for Supabase login and photo storage), then the app.
- Logging in: any number gets "sent" a code; the code is always `123456`.
- Test people: see the top of `stack/seed.sql`. `tests/helpers.ts` signs anyone in directly.
- The signing key in `stack/keys.mjs` is for this local copy only.
