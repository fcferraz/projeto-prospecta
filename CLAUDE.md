# Prospecta — Guia para Assistentes de IA

Este arquivo é a fonte de verdade para qualquer IA (Claude Code,
Google Antigravity, Cursor, GitHub Copilot Workspace, Codex, etc.)
que vá trabalhar neste repositório. **Leia este documento inteiro
antes de fazer alterações.**

---

## 1. O que é o Prospecta

É um CRM/SaaS de prospecção B2B com IA. Cada usuário:
1. Faz raspagem de empresas no Google Maps (via Apify).
2. Enriquece os leads visitando o site da empresa (via Firecrawl).
3. Gera e-mails personalizados com IA (via OpenRouter).
4. Dispara cold e-mails pelo Gmail SMTP (via Edge Function).

Cada usuário usa **as próprias chaves de API**, cadastradas na tela
de Configurações e salvas na tabela `user_settings`.

---

## 2. Stack e versões

- React **19**, TypeScript, Vite **8**
- React Router DOM **7**
- Supabase JS **2** (Auth + Postgres + Edge Functions)
- Lucide React (ícones)
- CSS puro (sem Tailwind, sem styled-components)

Não introduza Tailwind, MUI, shadcn ou outra lib de UI sem
discutir antes. O estilo segue o padrão CSS variables em
[src/index.css](src/index.css).

---

## 3. Estrutura de arquivos

```
src/
├── App.tsx              # BrowserRouter + guard de sessão + estilos do layout
├── main.tsx             # ReactDOM.createRoot
├── index.css            # Variáveis CSS, login, tabela de leads, alerts
├── pages/
│   ├── Login.tsx        # signin / signup / forgot password (3 modos no mesmo form)
│   ├── ResetPassword.tsx# Tela acionada via evento PASSWORD_RECOVERY do Supabase
│   ├── Leads.tsx        # Tabela de leads + botão de envio de e-mail
│   ├── Scrape.tsx       # Form de raspagem (segmento, localização, quantidade)
│   └── Settings.tsx     # CRUD de user_settings (API keys + prompt + Gmail)
└── services/
    ├── supabase.ts      # createClient() único — importe daqui em todo lugar
    ├── apify.ts         # Raspagem Google Maps / Leads Finder
    ├── firecrawl.ts     # Enriquecimento de leads
    ├── openrouter.ts    # Geração de cold e-mail por IA
    ├── email.ts         # Invoca a Edge Function `send-email`
    ├── leads.ts         # CRUD de leads + scrape_jobs no Postgres
    └── metrics.ts       # Métricas para o dashboard
supabase/
├── migrations/
│   ├── 0000_user_settings.sql           # PRIMEIRO — cria user_settings + RLS
│   ├── 0001_scrape_jobs_and_leads.sql   # SEGUNDO — cria scrape_jobs e leads + RLS
│   └── 0002_firecrawl_api_key.sql       # TERCEIRO — adiciona firecrawl_api_key
└── functions/
    └── send-email/
        └── index.ts     # Deno Edge Function (SMTP Gmail via denomailer)
```

---

## 4. Modelo de dados

Todas as tabelas têm **RLS** ativada, com policies `auth.uid() = user_id`.

### `user_settings`
- PK: `user_id` (FK → `auth.users`, cascade on delete)
- Colunas: `apify_api_key`, `openrouter_api_key`, `firecrawl_api_key`,
  `email_remetente`, `senha_app_email`, `custom_prompt`,
  `created_at`, `updated_at`
- Inserção/atualização é feita com `upsert({...}, { onConflict: 'user_id' })`

### `scrape_jobs`
- 1 linha por execução de raspagem
- Campos chave: `segmento`, `localizacao`, `quantidade_solicitada`,
  `quantidade_retornada`, `status` (`success` | `error` | `running`)

### `leads`
- 1 linha por empresa encontrada
- FK opcional: `scrape_job_id` (set null on delete)
- Tem índice único `(user_id, place_id)` quando `place_id` não é null —
  evita duplicar a mesma empresa para o mesmo usuário
- Campos de e-mail: `email_enviado` (bool), `email_enviado_em` (timestamptz)
- Campo `raw_data` é `jsonb` com o payload bruto da raspagem

---

## 5. Autenticação e roteamento

Em [src/App.tsx](src/App.tsx):
- Sem sessão → renderiza `<Login />` (sem `BrowserRouter`).
- Com sessão → renderiza o layout completo com `<BrowserRouter>` e
  as rotas `/leads`, `/scrape`, `/settings`.
- Evento `PASSWORD_RECOVERY` do `onAuthStateChange` → renderiza
  `<ResetPassword />` (bypass do guard de sessão).
- Após resetar a senha, o app chama `signOut()` e redireciona para `/`.

**Convenção importante:** Toda nova rota privada deve ser declarada
dentro do `<Routes>` em `App.tsx`, NÃO em um arquivo separado.

---

## 6. Variáveis de ambiente

Apenas duas variáveis usadas no frontend (ambas com prefixo `VITE_`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Lidas só em [src/services/supabase.ts](src/services/supabase.ts).
**Não adicione novas variáveis `VITE_*` para chaves de API de terceiros.**
Todas as chaves de Apify/Firecrawl/OpenRouter/Gmail ficam em
`user_settings` no Postgres, isoladas por usuário via RLS.

---

## 7. Convenções de código

- **Idioma:** UI 100% em Português. Comentários e nomes de variáveis
  geralmente em português também. Tipos e código boilerplate em inglês.
- **Componentes:** export nomeado (`export function Login() {}`),
  não default. Exceção: `App.tsx` (`export default App`).
- **Estado:** `useState` local nas páginas. Nada de Redux/Zustand.
- **Side effects:** chamadas Supabase direto dentro do componente
  ou em `services/*`. Não usar React Query.
- **Estilos:** classe CSS em `index.css` para padrões reutilizáveis
  (`.card`, `.btn-primary`, `.input-group`, `.alert.error`, etc.).
  Estilos one-off podem ficar inline ou em `<style>` no fim do JSX
  (ver `App.tsx` para exemplo).
- **Mensagens de erro:** sempre em PT-BR, voltadas pro usuário final.
- **Variáveis CSS:** use as do `:root` em `index.css`
  (`var(--accent-primary)`, `var(--bg-card)`, `var(--radius-md)` etc.).

---

## 8. Como adicionar uma nova integração / API

Padrão usado pelas integrações existentes (Apify, Firecrawl, OpenRouter):

1. Adicionar a coluna no `user_settings` via nova migration
   (`000X_descrição.sql`) com `alter table ... add column if not exists`.
2. Adicionar o campo no state inicial do [Settings.tsx](src/pages/Settings.tsx).
3. Adicionar o input correspondente no form (sempre `type="password"`).
4. Criar `src/services/<integracao>.ts` com uma função
   `getXxxToken()` que lê de `user_settings` autenticando o usuário.
5. Se a integração precisar de credenciais sensíveis em runtime de
   servidor (ex.: SMTP), use uma Edge Function em
   `supabase/functions/<nome>/index.ts` que lê do `user_settings`
   após validar o JWT.

**Nunca** coloque chaves de API em `.env`, hardcoded no código, nem
em código rodando no navegador exposto a outros usuários.

---

## 9. Edge Function `send-email`

- Roda em Deno (Supabase).
- Lê `email_remetente` e `senha_app_email` do `user_settings` do
  usuário autenticado.
- Envia via `smtp.gmail.com:465` (TLS) usando `denomailer`.
- A senha do Gmail deve ser uma **senha de aplicativo** (App Password),
  não a senha de login da conta.
- Para fazer deploy: `supabase functions deploy send-email`.

---

## 10. Fluxo de recuperação de senha

1. Usuário clica em "Esqueceu sua senha?" no Login → modo `forgot`.
2. App chama
   `supabase.auth.resetPasswordForEmail(email, { redirectTo: '${origin}/reset-password' })`.
3. Supabase envia e-mail com link assinado.
4. Usuário clica no link → cai em `/reset-password` com sessão de
   recuperação ativa.
5. `onAuthStateChange` dispara evento `PASSWORD_RECOVERY` → `App.tsx`
   ativa `isRecovering` → renderiza `<ResetPassword />`.
6. `updateUser({ password })` → `signOut()` → redirect pro login.

Para isso funcionar, no painel do Supabase, em
**Authentication → URL Configuration**, devem estar configurados:
- **Site URL:** `http://localhost:5173` (ou domínio de produção)
- **Redirect URLs:** `http://localhost:5173/**` (wildcard)

---

## 11. Comandos comuns

```bash
npm install                    # após cada git pull com mudanças em package.json
npm run dev                    # dev server na porta 5173
npm run build                  # type-check + build de produção
npm run lint                   # checagem ESLint

supabase db push               # aplica migrations
supabase functions deploy send-email
```

---

## 12. Anti-patterns a evitar

- ❌ Adicionar novas variáveis `VITE_*` para credenciais sensíveis
  (elas vão pro bundle e ficam visíveis no navegador).
- ❌ Criar tabelas sem RLS.
- ❌ Importar `createClient` em outros lugares — sempre reutilize a
  instância de `src/services/supabase.ts`.
- ❌ Misturar inglês e português na UI (manter PT-BR para textos
  visíveis ao usuário).
- ❌ Substituir CSS por Tailwind/styled-components sem alinhamento.
- ❌ Mexer no boilerplate de `App.tsx` (`Sidebar`, `Topbar`, layout)
  sem necessidade — toda a app está acoplada ao layout atual.
- ❌ Commitar `.env.local`, `dist/`, ou qualquer arquivo que case com
  `*.local` (o `.gitignore` já protege, mas verifique).

---

## 13. Quando estiver em dúvida

- O componente é uma página? Vai em `src/pages/`.
- É uma integração com API externa? Vai em `src/services/`.
- É lógica que precisa rodar do lado do servidor com credenciais
  sensíveis? Edge Function em `supabase/functions/`.
- É mudança de schema? Migration em `supabase/migrations/`, sempre
  numerada sequencialmente e com `if not exists` para ser idempotente.
- É uma alteração de UI? Cheque se já existe uma classe em `index.css`
  antes de criar uma nova.

Se ainda em dúvida, pergunte ao usuário antes de fazer mudanças
estruturais.
