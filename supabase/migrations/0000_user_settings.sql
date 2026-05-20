-- =========================================================
-- Prospecta — Migração 0000
-- Tabela de configurações por usuário (chaves de API,
-- credenciais de e-mail e prompt base da IA).
--
-- Esta migration roda ANTES de 0001 e 0002. É idempotente
-- (`if not exists`) para que projetos já em produção possam
-- aplicá-la sem efeitos colaterais.
-- =========================================================

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,

  apify_api_key text,
  openrouter_api_key text,

  email_remetente text,
  senha_app_email text,

  custom_prompt text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------
-- RLS — cada usuário só vê e edita o próprio registro
-- -----------------------------
alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update using (auth.uid() = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own" on public.user_settings
  for delete using (auth.uid() = user_id);
