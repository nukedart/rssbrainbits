-- Client-side error reports. Inserts only; read via dashboard/service role.
create table if not exists client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  user_id uuid default auth.uid(),
  message text, stack text, url text, app_version text, ua text
);
alter table client_errors enable row level security;
drop policy if exists "insert own errors" on client_errors;
create policy "insert own errors" on client_errors for insert to authenticated with check (user_id = auth.uid());
-- no select policy: read via dashboard/service role only
