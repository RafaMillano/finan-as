# Junto — Finanças

App de finanças pessoais e familiares. Cada pessoa lança suas próprias contas e
transações; o que for marcado como "compartilhado" fica visível para o resto
da família. Nome provisório — troque quando decidir a marca definitiva.

Stack: React + Vite + TypeScript + Tailwind v4 + Supabase, empacotado como PWA
(instalável no celular). Ver `PLANO.md` para o roadmap completo por fases.

## Configuração inicial

1. **Crie um projeto Supabase** (gratuito) em [supabase.com](https://supabase.com) —
   um projeto novo, separado de qualquer outro que você já tenha.
2. No **SQL Editor** do projeto, rode o conteúdo de
   [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
   Isso cria as tabelas, as políticas de RLS e as funções de criar/entrar em família.
3. Copie `.env.example` para `.env.local` e preencha com a URL e a `anon key`
   do seu projeto (Project Settings → API):

   ```bash
   cp .env.example .env.local
   ```

4. Instale as dependências e rode o servidor de desenvolvimento:

   ```bash
   npm install
   npm run dev
   ```

5. Abra o app, crie sua conta (e-mail/senha), crie a família e comece a usar.
   Para adicionar sua esposa: crie a família, copie o `invite_code` (aparece na
   tabela `families` no Supabase — a tela de "convidar" ainda não existe na UI,
   é o próximo passo natural) e ela entra pela aba "Entrar com código".

## Assistente de IA (aba "Assistente")

Lançar por linguagem natural ("gastei 50 na padaria no cartão") e fazer
perguntas sobre as finanças ("quanto gastei com mercado esse mês?") roda numa
Supabase Edge Function (`supabase/functions/assistant`), não no navegador — a
chave da IA nunca fica exposta no cliente.

Usa o **Gemini** (Google) pelo endpoint compatível com OpenAI — mesmo padrão
do La Verna (`src/lib/ai.server.ts`) — porque tem nível gratuito de verdade,
sem cartão. Dá pra trocar para outro provedor depois só mudando essa Edge
Function, sem tocar no resto do app.

1. Pegue uma chave gratuita em [aistudio.google.com](https://aistudio.google.com) → "Get API key".
2. Instale a Supabase CLI (`npm i -g supabase` ou use `npx supabase`) e faça login:

   ```bash
   npx supabase login
   npx supabase link --project-ref <seu-project-ref>
   ```

3. Configure o secret e publique a função:

   ```bash
   npx supabase secrets set GEMINI_API_KEY=sua-chave-aqui
   npx supabase functions deploy assistant
   ```

4. Pronto — a aba "Assistente" já funciona. Ela sempre pede uma confirmação
   antes de salvar qualquer lançamento (nunca grava direto), e se não tiver
   certeza de qual conta ou categoria usar, pergunta antes de agir.

## Comandos

| Tarefa | Comando |
| --- | --- |
| Dev server | `npm run dev` |
| Build de produção | `npm run build` |
| Lint | `npm run lint` |
| Preview do build | `npm run preview` |

## Deploy

Recomendado: Netlify (mesmo provedor do La Verna, você já conhece o fluxo).
Build command: `npm run build`, publish directory: `dist`. Configure as
variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no painel do Netlify.

## Modelo de dados (Fase 1)

- `families` — o espaço da família (tenant).
- `family_members` — quem pertence a cada família, com `display_name` e `role`.
- `accounts` — carteiras/contas/cartões, cada uma com um dono (`owner_id`) e uma
  `visibility` (`private` por padrão, ou `shared`).
- `categories` — taxonomia de receita/despesa, compartilhada dentro da família.
- `transactions` — lançamentos, sempre presos a uma conta; a visibilidade da
  transação segue a visibilidade da conta.

Tudo protegido por RLS no Postgres — o mesmo padrão de `security definer`
helpers usado no La Verna Sistema, só que com "família" no lugar de "agência".
