-- FitNow — Esquema PostgreSQL para Supabase (con Row Level Security)
-- Ejecuta este archivo completo en Supabase -> SQL Editor -> New Query -> Run

create extension if not exists "pgcrypto";

-- 1. Perfil y objetivos diarios
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Mi perfil',
  daily_kcal_target integer not null default 1850 check (daily_kcal_target between 800 and 6000),
  daily_protein_g integer not null default 150 check (daily_protein_g between 30 and 400),
  daily_carbs_g integer not null default 175 check (daily_carbs_g between 0 and 800),
  daily_fat_g integer not null default 60 check (daily_fat_g between 15 and 250),
  daily_deficit_target integer not null default 500 check (daily_deficit_target between -1500 and 2000),
  dietary_notes text not null default '',
  garmin_api_key_enc text,
  updated_at timestamptz not null default now()
);

-- 2. Objetivos por mes / fecha específica
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  start_date date not null default current_date,
  target_date date not null,
  start_weight_kg numeric(5,2),
  target_weight_kg numeric(5,2),
  start_body_fat_pct numeric(4,1),
  target_body_fat_pct numeric(4,1),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_goals_user_active on public.goals (user_id, is_active);

-- 3. Comidas (planificadas con IA o registradas por foto/texto/manual)
create table if not exists public.meal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  slot text not null check (slot in ('desayuno', 'almuerzo', 'cena', 'snack', 'post_entreno', 'extra')),
  name text not null,
  items jsonb not null default '[]'::jsonb,
  kcal integer not null check (kcal >= 0),
  protein_g numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,1) not null default 0 check (fat_g >= 0),
  source text not null default 'manual' check (source in ('photo', 'text', 'ai_plan', 'manual', 'quick')),
  status text not null default 'consumed' check (status in ('planned', 'consumed')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_meal_entries_user_date on public.meal_entries (user_id, date);

-- 4. Registro de peso y porcentaje de grasa
create table if not exists public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  weight_kg numeric(5,2) not null check (weight_kg between 25 and 300),
  body_fat_pct numeric(4,1) check (body_fat_pct is null or body_fat_pct between 3 and 70),
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists idx_body_metrics_user_date on public.body_metrics (user_id, date desc);

-- 5. Gasto energético diario (Garmin Connect o manual)
create table if not exists public.daily_energy (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  total_kcal integer not null check (total_kcal >= 0),
  resting_kcal integer check (resting_kcal is null or resting_kcal >= 0),
  active_kcal integer check (active_kcal is null or active_kcal >= 0),
  steps integer check (steps is null or steps >= 0),
  source text not null default 'manual' check (source in ('garmin', 'manual')),
  synced_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists idx_daily_energy_user_date on public.daily_energy (user_id, date desc);

-- 6. Entrenamientos (Garmin Connect o manual)
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  garmin_activity_id text,
  date date not null,
  title text not null,
  activity_type text not null default 'other',
  duration_min integer not null default 0 check (duration_min >= 0),
  calories_kcal integer not null default 0 check (calories_kcal >= 0),
  avg_hr integer,
  distance_km numeric(6,2),
  source text not null default 'garmin' check (source in ('garmin', 'manual')),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_workouts_user_garmin
  on public.workouts (user_id, garmin_activity_id)
  where garmin_activity_id is not null;

create index if not exists idx_workouts_user_date on public.workouts (user_id, date desc);

-- Seguridad: Row Level Security (cada usuario solo ve y edita sus propios datos)
alter table public.user_profiles enable row level security;
alter table public.goals enable row level security;
alter table public.meal_entries enable row level security;
alter table public.body_metrics enable row level security;
alter table public.daily_energy enable row level security;
alter table public.workouts enable row level security;

create policy "users_own_profile" on public.user_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "users_own_goals" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "users_own_meals" on public.meal_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "users_own_body_metrics" on public.body_metrics
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "users_own_daily_energy" on public.daily_energy
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "users_own_workouts" on public.workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
