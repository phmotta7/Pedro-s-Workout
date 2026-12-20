-- Pedro Workout — schema inicial
-- Banco offline-first: o celular é a fonte primária; a nuvem é sincronizada em segundo plano.
-- Todas as tabelas têm RLS: cada usuário só enxerga e altera as próprias linhas.

-- ---------------------------------------------------------------------------
-- Perfil (uma linha por usuário)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  display_name text not null default 'Pedro',
  height_cm numeric(5, 1) not null default 175,
  start_weight_kg numeric(5, 1) not null default 78.0,
  target_weight_kg numeric(5, 1) not null default 72.0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Sessões de treino
-- exercises é um retrato (jsonb) dos exercícios e metas daquele treino.
-- ---------------------------------------------------------------------------
create table if not exists public.workout_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_number smallint not null check (workout_number between 1 and 5),
  plan_week smallint not null check (plan_week between 1 and 12),
  kind text not null check (kind in ('full', 'plan_b')),
  status text not null check (status in ('active', 'completed', 'discarded')),
  started_at timestamptz not null,
  completed_at timestamptz,
  sleep_hours numeric(3, 1),
  energy smallint check (energy between 1 and 5),
  note text not null default '',
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists workout_sessions_user_completed_idx
  on public.workout_sessions (user_id, status, completed_at desc);

-- ---------------------------------------------------------------------------
-- Séries registradas (uma linha por série)
-- exercise_id é o "lugar" no plano (progressão); performed_id é o exercício
-- que realmente foi feito (igual ou substituto, quando a máquina estava ocupada).
-- ---------------------------------------------------------------------------
create table if not exists public.set_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  exercise_id text not null,
  performed_id text not null,
  performed_name text not null,
  set_index smallint not null check (set_index >= 0),
  weight numeric(6, 2) not null default 0 check (weight >= 0),
  reps smallint not null check (reps >= 0),
  target_weight numeric(6, 2),
  target_reps smallint,
  completed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists set_logs_session_idx on public.set_logs (session_id);
create index if not exists set_logs_user_idx on public.set_logs (user_id);

-- ---------------------------------------------------------------------------
-- Medidas corporais (uma linha por semana do plano)
-- ---------------------------------------------------------------------------
create table if not exists public.measurements (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week smallint not null check (week between 1 and 12),
  measured_on date not null,
  weight_kg numeric(5, 1) check (weight_kg is null or weight_kg > 0),
  waist_cm numeric(5, 1) check (waist_cm is null or waist_cm > 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists measurements_user_week_idx on public.measurements (user_id, week);

-- ---------------------------------------------------------------------------
-- Fotos das máquinas (metadados; o arquivo fica no Storage)
-- ---------------------------------------------------------------------------
create table if not exists public.exercise_photos (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null,
  storage_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, exercise_id)
);

-- ---------------------------------------------------------------------------
-- Privilégios e RLS
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.workout_sessions to authenticated;
grant select, insert, update, delete on public.set_logs to authenticated;
grant select, insert, update, delete on public.measurements to authenticated;
grant select, insert, update, delete on public.exercise_photos to authenticated;
revoke all on public.profiles, public.workout_sessions, public.set_logs, public.measurements, public.exercise_photos from anon;

alter table public.profiles enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.set_logs enable row level security;
alter table public.measurements enable row level security;
alter table public.exercise_photos enable row level security;

drop policy if exists "profiles_owner_all" on public.profiles;
create policy "profiles_owner_all" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "workout_sessions_owner_all" on public.workout_sessions;
create policy "workout_sessions_owner_all" on public.workout_sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "set_logs_owner_all" on public.set_logs;
create policy "set_logs_owner_all" on public.set_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "measurements_owner_all" on public.measurements;
create policy "measurements_owner_all" on public.measurements
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "exercise_photos_owner_all" on public.exercise_photos;
create policy "exercise_photos_owner_all" on public.exercise_photos
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Storage privado para as fotos das máquinas
-- Caminho: {user_id}/{exercise_id}-{timestamp}.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exercise-photos',
  'exercise-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "exercise_photos_storage_select" on storage.objects;
create policy "exercise_photos_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "exercise_photos_storage_insert" on storage.objects;
create policy "exercise_photos_storage_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "exercise_photos_storage_update" on storage.objects;
create policy "exercise_photos_storage_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "exercise_photos_storage_delete" on storage.objects;
create policy "exercise_photos_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Recarrega o cache do PostgREST para enxergar as tabelas novas imediatamente.
notify pgrst, 'reload schema';
