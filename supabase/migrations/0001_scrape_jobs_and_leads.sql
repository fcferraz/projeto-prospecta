-- =========================================================
-- Prospecta — Migração 0001
-- Tabelas para rastrear raspagens e leads coletados
-- =========================================================

-- -----------------------------
-- Tabela: scrape_jobs
-- Cada execução de raspagem (ex.: "Clínicas em SP")
-- -----------------------------
create table if not exists public.scrape_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null default 'google_maps',
  segmento text not null,
  localizacao text not null,
  quantidade_solicitada int not null,
  quantidade_retornada int not null default 0,
  status text not null default 'success', -- success | error | running
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists scrape_jobs_user_created_idx
  on public.scrape_jobs (user_id, created_at desc);

-- -----------------------------
-- Tabela: leads
-- Cada empresa retornada por uma raspagem
-- -----------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scrape_job_id uuid references public.scrape_jobs(id) on delete set null,
  source text not null default 'google_maps',

  nome_empresa text not null,
  categoria text,
  endereco text,
  cidade text,
  estado text,
  pais text,

  telefone text,
  email text,
  website text,

  avaliacao numeric(3,2),
  num_avaliacoes int,

  google_maps_url text,
  place_id text,

  raw_data jsonb,

  email_enviado boolean not null default false,
  email_enviado_em timestamptz,

  created_at timestamptz not null default now()
);

create index if not exists leads_user_created_idx
  on public.leads (user_id, created_at desc);

create index if not exists leads_user_email_enviado_idx
  on public.leads (user_id, email_enviado);

create index if not exists leads_scrape_job_idx
  on public.leads (scrape_job_id);

-- Evita duplicar a mesma empresa para o mesmo usuário
create unique index if not exists leads_user_place_unique
  on public.leads (user_id, place_id)
  where place_id is not null;

-- -----------------------------
-- RLS — cada usuário só vê os próprios dados
-- -----------------------------
alter table public.scrape_jobs enable row level security;
alter table public.leads enable row level security;

drop policy if exists "scrape_jobs_select_own" on public.scrape_jobs;
create policy "scrape_jobs_select_own" on public.scrape_jobs
  for select using (auth.uid() = user_id);

drop policy if exists "scrape_jobs_insert_own" on public.scrape_jobs;
create policy "scrape_jobs_insert_own" on public.scrape_jobs
  for insert with check (auth.uid() = user_id);

drop policy if exists "scrape_jobs_update_own" on public.scrape_jobs;
create policy "scrape_jobs_update_own" on public.scrape_jobs
  for update using (auth.uid() = user_id);

drop policy if exists "scrape_jobs_delete_own" on public.scrape_jobs;
create policy "scrape_jobs_delete_own" on public.scrape_jobs
  for delete using (auth.uid() = user_id);

drop policy if exists "leads_select_own" on public.leads;
create policy "leads_select_own" on public.leads
  for select using (auth.uid() = user_id);

drop policy if exists "leads_insert_own" on public.leads;
create policy "leads_insert_own" on public.leads
  for insert with check (auth.uid() = user_id);

drop policy if exists "leads_update_own" on public.leads;
create policy "leads_update_own" on public.leads
  for update using (auth.uid() = user_id);

drop policy if exists "leads_delete_own" on public.leads;
create policy "leads_delete_own" on public.leads
  for delete using (auth.uid() = user_id);
