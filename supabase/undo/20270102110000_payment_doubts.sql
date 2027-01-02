-- Undo of 20270102110000_payment_doubts.sql.
-- Takes away: the warnings that a payment may be the same as another one. An exact copy of a screenshot is still refused.
-- Data lost: the small fingerprints and the codes read from screenshots. Payments and screenshots stay.
-- Website and app: work with either version (without it they simply show no warning), so nothing to roll back first.
begin;
drop function if exists public.review_doubts(uuid);
drop function if exists public.record_doubts(uuid, uuid, text, text);
drop function if exists public.payment_doubts(uuid, uuid, text, text, uuid);
drop function if exists public.note_proof(text, text, bytea, uuid, text);
drop function if exists public.proof_looks(text, text);
drop index if exists public.payment_proof_files_looks_like;
alter table public.payment_proof_files drop column if exists look, drop column if exists looks_like, drop column if exists seen_ref;
commit;
