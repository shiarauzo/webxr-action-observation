-- Optional Supabase schema. The app works without it.
-- Use the anon key only in VITE_SUPABASE_ANON_KEY. Never the service_role key.
-- With anon RLS, the researcher data view lists local sessions and can fetch
-- one remote row by participant_code. It cannot list every participant.

create table if not exists public.sessions (
  participant_code text primary key,
  group_name text not null check (group_name in ('observe', 'practice', 'control')),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.sessions enable row level security;

-- Anyone with the anon key may insert or upsert a session they just ran.
create policy "anon_insert_sessions"
  on public.sessions
  for insert
  to anon
  with check (true);

create policy "anon_update_sessions"
  on public.sessions
  for update
  to anon
  using (true)
  with check (true);

-- Select is allowed so a returning participant can load day 0 by code.
-- Do not put identifiable data in payload.
create policy "anon_select_sessions"
  on public.sessions
  for select
  to anon
  using (true);

-- If you later need a private researcher dump, use the Supabase dashboard
-- or a server with the service_role key. That key must never ship in this app.
