-- =========================================================
-- Prospecta — Migração 0002
-- Adiciona a chave de API do Firecrawl em user_settings
-- =========================================================

alter table public.user_settings
  add column if not exists firecrawl_api_key text;
