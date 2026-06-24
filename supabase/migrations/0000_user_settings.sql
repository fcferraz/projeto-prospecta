-- 0000_user_settings.sql
-- Tabela de configurações do usuário (chaves de API, credenciais de e-mail, prompt)
-- Execute PRIMEIRO, antes de qualquer outra migration.

create table if not exists public.user_settings (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  apify_api_key       text,
  firecrawl_api_key   text,
  openrouter_api_key  text,
  email_remetente     text,
  senha_app_email     text,
  custom_prompt       text default
    'Olá {nome_empresa},

Somos especializados em ajudar empresas do setor de {setor} em {localizacao} a crescerem com estratégias digitais comprovadas.

Gostaria de conversar sobre como podemos ajudar o seu negócio?

Abraços,
[Seu nome]',
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

-- RLS: cada usuário só acessa o próprio registro
alter table public.user_settings enable row level security;

create policy "Usuário lê próprias configurações"
  on public.user_settings for select
  using (auth.uid() = user_id);

create policy "Usuário insere próprias configurações"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

create policy "Usuário atualiza próprias configurações"
  on public.user_settings for update
  using (auth.uid() = user_id);

-- Trigger: atualiza updated_at automaticamente
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();
