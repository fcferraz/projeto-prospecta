-- 0001_scrape_jobs_and_leads.sql
-- Tabelas de jobs de raspagem e leads encontrados.
-- Execute APÓS 0000_user_settings.sql.

-- ── scrape_jobs ──────────────────────────────────────────────
create table if not exists public.scrape_jobs (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  segmento              text not null,
  localizacao           text not null,
  quantidade_solicitada integer not null default 20,
  quantidade_retornada  integer,
  status                text not null default 'running'
                          check (status in ('running', 'success', 'error')),
  erro                  text,
  created_at            timestamptz default now(),
  updated_at            timestamptz default now()
);

alter table public.scrape_jobs enable row level security;

create policy "Usuário vê próprios jobs"
  on public.scrape_jobs for select
  using (auth.uid() = user_id);

create policy "Usuário insere próprios jobs"
  on public.scrape_jobs for insert
  with check (auth.uid() = user_id);

create policy "Usuário atualiza próprios jobs"
  on public.scrape_jobs for update
  using (auth.uid() = user_id);

create trigger trg_scrape_jobs_updated_at
  before update on public.scrape_jobs
  for each row execute function public.set_updated_at();

-- ── leads ────────────────────────────────────────────────────
create table if not exists public.leads (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  scrape_job_id     uuid references public.scrape_jobs(id) on delete set null,

  -- Dados básicos do Google Maps
  nome_empresa      text not null,
  telefone          text,
  endereco          text,
  localizacao       text,
  setor             text,
  website           text,
  rating            numeric(3,1),
  total_reviews     integer,
  place_id          text,

  -- Dados enriquecidos via Firecrawl
  email             text,
  descricao         text,
  enriquecido       boolean default false,
  enriquecido_em    timestamptz,

  -- Envio de e-mail
  email_gerado      text,
  email_enviado     boolean default false,
  email_enviado_em  timestamptz,

  -- Payload bruto da raspagem
  raw_data          jsonb,

  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);

-- Índice único: evita duplicar a mesma empresa pro mesmo usuário
create unique index if not exists idx_leads_user_place
  on public.leads(user_id, place_id)
  where place_id is not null;

create index if not exists idx_leads_user_id on public.leads(user_id);
create index if not exists idx_leads_scrape_job on public.leads(scrape_job_id);

alter table public.leads enable row level security;

create policy "Usuário vê próprios leads"
  on public.leads for select
  using (auth.uid() = user_id);

create policy "Usuário insere próprios leads"
  on public.leads for insert
  with check (auth.uid() = user_id);

create policy "Usuário atualiza próprios leads"
  on public.leads for update
  using (auth.uid() = user_id);

create policy "Usuário deleta próprios leads"
  on public.leads for delete
  using (auth.uid() = user_id);

create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();
