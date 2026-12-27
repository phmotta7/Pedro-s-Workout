-- Pedro Workout — encerramento antecipado de semanas
-- Uma linha por semana encerrada antes dos 5 treinos (ex.: feriado com a academia fechada).
-- `skipped` guarda quantos treinos deixaram de ser feitos para o ciclo avançar sem
-- apagar nem inventar sessões concluídas.

create table if not exists public.plan_closures (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cycle smallint not null check (cycle >= 1),
  plan_week smallint not null check (plan_week between 1 and 12),
  skipped smallint not null check (skipped between 1 and 5),
  closed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists plan_closures_user_idx on public.plan_closures (user_id);

grant select, insert, update, delete on public.plan_closures to authenticated;
revoke all on public.plan_closures from anon;

alter table public.plan_closures enable row level security;

drop policy if exists "plan_closures_owner_all" on public.plan_closures;
create policy "plan_closures_owner_all" on public.plan_closures
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Recarrega o cache do PostgREST para enxergar a tabela nova imediatamente.
notify pgrst, 'reload schema';
