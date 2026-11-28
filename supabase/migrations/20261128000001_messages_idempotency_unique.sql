-- PostgreSQL's default NULL handling still permits multiple legacy rows without a key.
-- A non-partial unique index lets PostgREST upsert newly keyed messages by column name.
drop index if exists public.messages_idempotency_key_unique;
create unique index messages_idempotency_key_unique
  on public.messages (idempotency_key);

