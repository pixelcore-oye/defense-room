-- Extend the existing Defence Room tables without dropping the original fields.
alter table public.sessions
  add column if not exists title text,
  add column if not exists department text,
  add column if not exists project_text text,
  add column if not exists status text not null default 'in_progress',
  add column if not exists score integer,
  add column if not exists summary text,
  add column if not exists weak_topics jsonb not null default '[]'::jsonb,
  add column if not exists access_token_hash text,
  add column if not exists project_file_path text;

alter table public.messages
  add column if not exists examiner text,
  add column if not exists round integer,
  add column if not exists idempotency_key text;

create unique index if not exists messages_idempotency_key_unique
  on public.messages (idempotency_key)
  where idempotency_key is not null;

create index if not exists messages_session_round_created_idx
  on public.messages (session_id, round, created_at);

alter table public.sessions enable row level security;
alter table public.messages enable row level security;

-- All application reads and writes go through the Edge Functions using service_role.
-- Keep direct browser roles closed, including any broad grants inherited from PUBLIC.
revoke all on table public.sessions, public.messages from public, anon, authenticated;
grant select, insert, update, delete on table public.sessions, public.messages to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('projects', 'projects', false, 10485760, array['application/pdf']::text[])
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

