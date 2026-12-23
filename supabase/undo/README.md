# Undo files

From 23 Dec 2026, every new file in `supabase/migrations` gets a partner here with the **same name**, sent to the owner
together with it. When to run one: `docs/WHEN-THINGS-BREAK.md`, section 3. Older migrations have none.

Rules for writing one:

- Start with a comment: what it puts back, **what data is lost by undoing** ("nothing" if so), and which website version it
  goes with (roll the website back first if the new one needs what is removed).
- One transaction (`begin; ... commit;`). Running it twice must do no harm (`drop ... if exists`, `create or replace`).
- Put changed functions back exactly as the previous migration had them, with the same `grant`/`revoke` and RLS. An undo must
  never leave a table, function or permission more open than before the migration.
- Never delete players' data silently. If undoing would lose rows people entered (matches, payments, answers), or the old values
  can't be known, don't write statements that lose them: the file then says "No safe undo", why, and what the repair would be.
- Test it on a copy with data: migration, undo, then the migration again; the database tests pass after the last step.
- Not part of `supabase/migrations`, so tests, resets and Beta's set-up never run these by themselves.
