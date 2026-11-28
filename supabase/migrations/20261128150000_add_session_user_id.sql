alter table public.sessions
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists sessions_user_id_created_idx
  on public.sessions (user_id, created_at desc)
  where user_id is not null;
