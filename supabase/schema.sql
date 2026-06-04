-- Sport Mentor Supabase schema
-- Run this file in Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  gender text,
  goal text,
  fitness_level text,
  height_cm numeric,
  weight_kg numeric,
  target_weight_kg numeric,
  training_place text,
  training_days_per_week integer,
  onboarding_completed boolean not null default false,
  payload_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.custom_workouts (
  id uuid primary key default gen_random_uuid(),
  local_id text,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  payload_json jsonb not null default '{}'::jsonb,
  source text not null default 'local' check (source in ('local', 'favorite', 'shared')),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, local_id)
);

create table if not exists public.completed_workouts (
  id uuid primary key default gen_random_uuid(),
  local_id text,
  user_id uuid not null references auth.users(id) on delete cascade,
  training_day_id text,
  training_day_title text not null,
  completed_at timestamptz not null default now(),
  duration_seconds integer not null default 0,
  total_sets integer not null default 0,
  completed_sets integer not null default 0,
  total_volume_kg numeric not null default 0,
  source text not null default 'local',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, local_id)
);

create table if not exists public.completed_workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.completed_workouts(id) on delete cascade,
  exercise_id text not null,
  exercise_name text not null,
  muscle_group text,
  planned_sets integer not null default 0,
  completed_sets integer not null default 0,
  volume_kg numeric not null default 0,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.completed_workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.completed_workout_exercises(id) on delete cascade,
  set_index integer not null,
  weight_kg numeric not null default 0,
  reps integer not null default 0,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.body_weight_entries (
  id uuid primary key default gen_random_uuid(),
  local_id text,
  user_id uuid not null references auth.users(id) on delete cascade,
  weight_kg numeric not null,
  recorded_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, local_id)
);

create table if not exists public.shared_workouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  custom_workout_id uuid references public.custom_workouts(id) on delete set null,
  title text not null,
  description text,
  payload_json jsonb not null default '{}'::jsonb,
  goal text,
  level text,
  place text,
  likes_count integer not null default 0,
  downloads_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.favorite_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  shared_workout_id uuid not null references public.shared_workouts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, shared_workout_id)
);

create index if not exists custom_workouts_user_id_idx on public.custom_workouts(user_id);
create index if not exists completed_workouts_user_id_completed_at_idx on public.completed_workouts(user_id, completed_at desc);
create index if not exists completed_workout_exercises_workout_id_idx on public.completed_workout_exercises(workout_id);
create index if not exists completed_workout_sets_exercise_id_idx on public.completed_workout_sets(workout_exercise_id);
create index if not exists body_weight_entries_user_id_recorded_at_idx on public.body_weight_entries(user_id, recorded_at desc);
create index if not exists shared_workouts_created_at_idx on public.shared_workouts(created_at desc);
create index if not exists favorite_workouts_user_id_idx on public.favorite_workouts(user_id);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists set_custom_workouts_updated_at on public.custom_workouts;
create trigger set_custom_workouts_updated_at
before update on public.custom_workouts
for each row execute function public.set_updated_at();

drop trigger if exists set_completed_workouts_updated_at on public.completed_workouts;
create trigger set_completed_workouts_updated_at
before update on public.completed_workouts
for each row execute function public.set_updated_at();

drop trigger if exists set_body_weight_entries_updated_at on public.body_weight_entries;
create trigger set_body_weight_entries_updated_at
before update on public.body_weight_entries
for each row execute function public.set_updated_at();

drop trigger if exists set_shared_workouts_updated_at on public.shared_workouts;
create trigger set_shared_workouts_updated_at
before update on public.shared_workouts
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.custom_workouts enable row level security;
alter table public.completed_workouts enable row level security;
alter table public.completed_workout_exercises enable row level security;
alter table public.completed_workout_sets enable row level security;
alter table public.body_weight_entries enable row level security;
alter table public.shared_workouts enable row level security;
alter table public.favorite_workouts enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "custom_workouts_select_own" on public.custom_workouts;
create policy "custom_workouts_select_own" on public.custom_workouts
for select using (auth.uid() = user_id);

drop policy if exists "custom_workouts_insert_own" on public.custom_workouts;
create policy "custom_workouts_insert_own" on public.custom_workouts
for insert with check (auth.uid() = user_id);

drop policy if exists "custom_workouts_update_own" on public.custom_workouts;
create policy "custom_workouts_update_own" on public.custom_workouts
for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "custom_workouts_delete_own" on public.custom_workouts;
create policy "custom_workouts_delete_own" on public.custom_workouts
for delete using (auth.uid() = user_id);

drop policy if exists "completed_workouts_select_own" on public.completed_workouts;
create policy "completed_workouts_select_own" on public.completed_workouts
for select using (auth.uid() = user_id);

drop policy if exists "completed_workouts_insert_own" on public.completed_workouts;
create policy "completed_workouts_insert_own" on public.completed_workouts
for insert with check (auth.uid() = user_id);

drop policy if exists "completed_workouts_update_own" on public.completed_workouts;
create policy "completed_workouts_update_own" on public.completed_workouts
for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "completed_workouts_delete_own" on public.completed_workouts;
create policy "completed_workouts_delete_own" on public.completed_workouts
for delete using (auth.uid() = user_id);

drop policy if exists "completed_exercises_select_own" on public.completed_workout_exercises;
create policy "completed_exercises_select_own" on public.completed_workout_exercises
for select using (
  exists (
    select 1 from public.completed_workouts cw
    where cw.id = workout_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_exercises_insert_own" on public.completed_workout_exercises;
create policy "completed_exercises_insert_own" on public.completed_workout_exercises
for insert with check (
  exists (
    select 1 from public.completed_workouts cw
    where cw.id = workout_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_exercises_update_own" on public.completed_workout_exercises;
create policy "completed_exercises_update_own" on public.completed_workout_exercises
for update using (
  exists (
    select 1 from public.completed_workouts cw
    where cw.id = workout_id and cw.user_id = auth.uid()
  )
) with check (
  exists (
    select 1 from public.completed_workouts cw
    where cw.id = workout_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_exercises_delete_own" on public.completed_workout_exercises;
create policy "completed_exercises_delete_own" on public.completed_workout_exercises
for delete using (
  exists (
    select 1 from public.completed_workouts cw
    where cw.id = workout_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_sets_select_own" on public.completed_workout_sets;
create policy "completed_sets_select_own" on public.completed_workout_sets
for select using (
  exists (
    select 1
    from public.completed_workout_exercises cwe
    join public.completed_workouts cw on cw.id = cwe.workout_id
    where cwe.id = workout_exercise_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_sets_insert_own" on public.completed_workout_sets;
create policy "completed_sets_insert_own" on public.completed_workout_sets
for insert with check (
  exists (
    select 1
    from public.completed_workout_exercises cwe
    join public.completed_workouts cw on cw.id = cwe.workout_id
    where cwe.id = workout_exercise_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_sets_update_own" on public.completed_workout_sets;
create policy "completed_sets_update_own" on public.completed_workout_sets
for update using (
  exists (
    select 1
    from public.completed_workout_exercises cwe
    join public.completed_workouts cw on cw.id = cwe.workout_id
    where cwe.id = workout_exercise_id and cw.user_id = auth.uid()
  )
) with check (
  exists (
    select 1
    from public.completed_workout_exercises cwe
    join public.completed_workouts cw on cw.id = cwe.workout_id
    where cwe.id = workout_exercise_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "completed_sets_delete_own" on public.completed_workout_sets;
create policy "completed_sets_delete_own" on public.completed_workout_sets
for delete using (
  exists (
    select 1
    from public.completed_workout_exercises cwe
    join public.completed_workouts cw on cw.id = cwe.workout_id
    where cwe.id = workout_exercise_id and cw.user_id = auth.uid()
  )
);

drop policy if exists "body_weight_select_own" on public.body_weight_entries;
create policy "body_weight_select_own" on public.body_weight_entries
for select using (auth.uid() = user_id);

drop policy if exists "body_weight_insert_own" on public.body_weight_entries;
create policy "body_weight_insert_own" on public.body_weight_entries
for insert with check (auth.uid() = user_id);

drop policy if exists "body_weight_update_own" on public.body_weight_entries;
create policy "body_weight_update_own" on public.body_weight_entries
for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "body_weight_delete_own" on public.body_weight_entries;
create policy "body_weight_delete_own" on public.body_weight_entries
for delete using (auth.uid() = user_id);

drop policy if exists "shared_workouts_select_public" on public.shared_workouts;
create policy "shared_workouts_select_public" on public.shared_workouts
for select using (true);

drop policy if exists "shared_workouts_insert_own" on public.shared_workouts;
create policy "shared_workouts_insert_own" on public.shared_workouts
for insert with check (auth.uid() = owner_id);

drop policy if exists "shared_workouts_update_own" on public.shared_workouts;
create policy "shared_workouts_update_own" on public.shared_workouts
for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "shared_workouts_delete_own" on public.shared_workouts;
create policy "shared_workouts_delete_own" on public.shared_workouts
for delete using (auth.uid() = owner_id);

drop policy if exists "favorite_workouts_select_own" on public.favorite_workouts;
create policy "favorite_workouts_select_own" on public.favorite_workouts
for select using (auth.uid() = user_id);

drop policy if exists "favorite_workouts_insert_own" on public.favorite_workouts;
create policy "favorite_workouts_insert_own" on public.favorite_workouts
for insert with check (auth.uid() = user_id);

drop policy if exists "favorite_workouts_delete_own" on public.favorite_workouts;
create policy "favorite_workouts_delete_own" on public.favorite_workouts
for delete using (auth.uid() = user_id);
