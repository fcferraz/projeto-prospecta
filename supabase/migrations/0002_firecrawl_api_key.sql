-- 0002_firecrawl_api_key.sql
-- Adiciona coluna firecrawl_api_key caso não exista.
-- Idempotente: seguro executar mais de uma vez.
-- Execute APÓS 0001_scrape_jobs_and_leads.sql.

alter table public.user_settings
  add column if not exists firecrawl_api_key text;
