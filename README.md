# Prospecta

CRM/SaaS de prospecção B2B que usa IA para encontrar, enriquecer e
abordar potenciais clientes a partir de buscas no Google Maps.

> Projeto educacional. Cada aluno conecta o próprio Supabase e as
> próprias chaves de API — nada vem pré-configurado.

---

## ✨ O que o app faz

1. **Login / Cadastro / Recuperação de senha** com Supabase Auth.
2. **Raspagem de leads** via Apify (Google Maps) ou Leads Finder.
3. **Enriquecimento** dos leads via Firecrawl (visita o site da
   empresa e extrai e-mails e contexto).
4. **Mensagens personalizadas** por IA via OpenRouter
   (Anthropic / OpenAI) usando um prompt base com variáveis
   `{nome_empresa}`, `{setor}`, `{localizacao}`, `{telefone}`.
5. **Envio direto de cold e-mail** pelo Gmail do usuário,
   através de uma Edge Function do Supabase.

---

## 🧱 Stack

- **Frontend:** React 19 + Vite + TypeScript + React Router 7
- **Backend:** Supabase (Postgres + Auth + Edge Functions)
- **Integrações:** Apify, Firecrawl, OpenRouter, Gmail SMTP
- **Ícones:** Lucide
- **Estilo:** CSS puro (sem Tailwind), com variáveis CSS em
  [src/index.css](src/index.css).

---

## 🚀 Setup local

### Pré-requisitos
- Node.js **20+** e npm
- Uma conta gratuita no [Supabase](https://supabase.com)
- (Opcional, mas recomendado) [Supabase CLI](https://supabase.com/docs/guides/cli)

### Passo 1 — Clonar e instalar

```bash
git clone https://github.com/SEU-USUARIO/prospecta-app.git
cd prospecta-app
npm install
```

### Passo 2 — Criar o projeto no Supabase

1. Acesse https://supabase.com/dashboard e crie um novo projeto.
2. Em **Project Settings → API**, copie:
   - `Project URL` → vai virar `VITE_SUPABASE_URL`
   - `anon public key` → vai virar `VITE_SUPABASE_ANON_KEY`
3. Em **Authentication → URL Configuration**, configure:
   - **Site URL:** `http://localhost:5173`
   - **Redirect URLs:** adicione `http://localhost:5173/**`

### Passo 3 — Configurar variáveis de ambiente

```bash
cp .env.example .env.local
```

Edite o `.env.local` e cole os valores do passo 2.

### Passo 4 — Rodar as migrations do banco

As migrations ficam em [supabase/migrations/](supabase/migrations/).
Execute-as **em ordem** (0000 → 0001 → 0002).

**Opção A — Pelo painel do Supabase (mais simples):**
1. No dashboard, vá em **SQL Editor → New Query**.
2. Cole o conteúdo de cada arquivo `.sql` (na ordem) e clique em "Run".

**Opção B — Via Supabase CLI:**
```bash
supabase link --project-ref SEU-PROJECT-REF
supabase db push
```

### Passo 5 — Deploy da Edge Function de e-mail

A função em [supabase/functions/send-email/](supabase/functions/send-email/)
envia cold e-mails via Gmail SMTP. Para publicá-la:

```bash
supabase functions deploy send-email
```

### Passo 6 — Rodar a app

```bash
npm run dev
```

Abra http://localhost:5173, crie sua conta e vá em **Configurações**
para cadastrar suas chaves de Apify, Firecrawl, OpenRouter e e-mail.

---

## 🔑 Onde obter cada chave de API

| Serviço | Onde criar | Onde colar |
|---|---|---|
| **Supabase** | https://supabase.com/dashboard | `.env.local` |
| **Apify** | https://console.apify.com/account/integrations | Configurações no app |
| **Firecrawl** | https://www.firecrawl.dev/app/api-keys | Configurações no app |
| **OpenRouter** | https://openrouter.ai/keys | Configurações no app |
| **Gmail (senha de app)** | https://myaccount.google.com/apppasswords | Configurações no app |

> ⚠️ Para usar senha de aplicativo no Gmail é necessário ter
> autenticação em duas etapas (2FA) ativada na conta Google.

---

## 📜 Scripts disponíveis

```bash
npm run dev       # dev server (Vite, porta 5173)
npm run build     # type-check + build de produção
npm run preview   # roda o build localmente
npm run lint      # ESLint
```

---

## 📁 Estrutura do projeto

```
prospecta-app/
├── src/
│   ├── pages/              # Telas (Login, Leads, Scrape, Settings, ResetPassword)
│   ├── services/           # Cliente Supabase + wrappers das APIs externas
│   ├── App.tsx             # Roteamento + guard de auth + estilos do layout
│   ├── main.tsx            # Bootstrap do React
│   └── index.css           # Variáveis CSS, tipografia, login, tabela de leads
├── supabase/
│   ├── migrations/         # SQL de criação de tabelas e RLS
│   └── functions/
│       └── send-email/     # Edge Function que envia e-mails via Gmail SMTP
├── .env.example            # Modelo das variáveis de ambiente
├── .gitignore
├── AGENTS.md               # Ponteiro para CLAUDE.md (convenção universal)
├── CLAUDE.md               # Instruções para assistentes de IA
└── package.json
```

---

## 🤖 Trabalhando com assistentes de IA

Este repositório inclui um [CLAUDE.md](CLAUDE.md) com instruções
detalhadas de arquitetura e convenções para IAs como **Claude Code**,
**Google Antigravity**, **Cursor** e similares. Quando você abrir o
projeto em uma dessas ferramentas, o assistente deve ler esse arquivo
antes de fazer qualquer alteração.

---

## 🛡️ Segurança

- Nenhum segredo é versionado: `.env.local`, `dist/` e `node_modules/`
  estão no `.gitignore`.
- Todas as tabelas têm **Row Level Security (RLS)** ativada — cada
  usuário só lê e escreve nos próprios dados.
- A chave anon do Supabase é pública por design; a proteção real vem
  das policies RLS no banco.
- A Edge Function `send-email` valida o JWT do usuário antes de
  qualquer ação e usa as credenciais de Gmail salvas em
  `user_settings` (nenhuma credencial é hardcoded).

---

## 📄 Licença

Projeto educacional, sem licença comercial. Use, estude e modifique
à vontade dentro do contexto do curso.
