// Edge Function "assistant" — o cérebro do assistente de finanças por linguagem natural.
//
// Recebe uma mensagem do usuário (+ histórico curto da conversa), monta contexto
// financeiro real (contas, categorias, resumo do mês) e chama o Gemini pelo endpoint
// compatível com OpenAI (mesmo padrão usado no La Verna, ver src/lib/ai.server.ts).
// A IA decide entre:
//   (a) chamar a ferramenta `propose_transaction` quando o usuário relatou um gasto/receita, ou
//   (b) responder em texto livre quando é uma pergunta/análise ("quanto gastei com mercado?").
//
// Roda com o token do próprio usuário (repassado no header Authorization), então
// toda leitura do banco aqui já respeita as políticas de RLS — igual ao padrão
// `requireSupabaseAuth` do La Verna, só que em Deno.

import { createClient } from "npm:@supabase/supabase-js@2";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

// Nível gratuito do Gemini derruba os modelos "de ponta" com 503 (sobrecarga) de vez
// em quando — por isso o retry e o fallback.
//
// Modelo principal é o "lite" — o mais rápido do catálogo. Toda proposta da IA
// passa por confirmação do usuário antes de gravar, então um erro ocasional de
// interpretação é pego ali; não vale a pena trocar velocidade por "inteligência
// extra" nessa tarefa. Se o lite estiver sobrecarregado (503), cai pro flash
// "normal" como plano B — mais lento, mas ainda funciona.
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const MODEL = "gemini-flash-lite-latest";
const FALLBACK_MODEL = "gemini-3-flash-preview";
const MAX_TOKENS = 400; // respostas curtas = geração mais rápida

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

interface ProposeTransactionInput {
  kind: "income" | "expense";
  amount: number;
  account_name: string;
  category_name?: string;
  description?: string;
  occurred_on: string;
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

function findBestMatch<T extends { id: string; name: string }>(items: T[], query: string | undefined): T | null {
  if (!query) return null;
  const target = normalize(query);
  return (
    items.find((item) => normalize(item.name) === target) ??
    items.find((item) => normalize(item.name).includes(target) || target.includes(normalize(item.name))) ??
    null
  );
}

const PROPOSE_TRANSACTION_TOOL = {
  type: "function",
  function: {
    name: "propose_transaction",
    description: "Registra um lançamento financeiro (receita ou despesa) relatado pelo usuário.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["income", "expense"] },
        amount: { type: "number" },
        account_name: { type: "string" },
        category_name: { type: "string" },
        description: { type: "string" },
        occurred_on: { type: "string", description: "Data YYYY-MM-DD, hoje se não especificado." },
      },
      required: ["kind", "amount", "account_name", "occurred_on"],
    },
  },
};

async function callGemini(model: string, messages: unknown[]): Promise<Response> {
  return fetch(GEMINI_BASE, {
    method: "POST",
    headers: { Authorization: `Bearer ${GEMINI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      tools: [PROPOSE_TRANSACTION_TOOL],
      tool_choice: "auto",
      max_tokens: MAX_TOKENS,
    }),
  });
}

async function chatWithRetry(messages: unknown[]) {
  let lastStatus = 0;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, attempt * 1500));
    const res = await callGemini(MODEL, messages);
    if (res.ok) return res.json();
    lastStatus = res.status;
    if (lastStatus === 429) throw new Error("Limite gratuito do Gemini atingido por agora. Tenta de novo em alguns instantes.");
    if (lastStatus !== 503) break; // 503 = alta demanda: tenta de novo; outros erros: aborta
  }

  if (lastStatus === 503) {
    const res = await callGemini(FALLBACK_MODEL, messages);
    if (res.ok) return res.json();
    lastStatus = res.status;
  }

  throw new Error(`Falha ao chamar o Gemini (status ${lastStatus}).`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY não configurada nos secrets da função.");
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Sem sessão.");

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { message, history = [] } = (await req.json()) as { message: string; history?: ChatTurn[] };

    // Dispara tudo que não depende do usuário em paralelo com a checagem de sessão
    // (RLS já filtra essas três pelo próprio token, não precisa esperar getUser()).
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
    const [userResult, accountsResult, categoriesResult, transactionsResult] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("accounts").select("id, name, type"),
      supabase.from("categories").select("id, name, kind"),
      supabase.from("transactions").select("kind, amount, category_id, occurred_on").gte("occurred_on", monthStart),
    ]);

    const user = userResult.data.user;
    if (!user) throw new Error("Sessão inválida.");

    const accounts = accountsResult.data;
    const categories = categoriesResult.data;
    const monthTransactions = transactionsResult.data;

    const { data: membership } = await supabase
      .from("family_members")
      .select("id, family_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!membership) throw new Error("Usuário sem família ativa.");

    const income = (monthTransactions ?? []).filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
    const expenseByCategory = new Map<string, number>();
    for (const t of monthTransactions ?? []) {
      if (t.kind !== "expense") continue;
      const catName = categories?.find((c) => c.id === t.category_id)?.name ?? "Sem categoria";
      expenseByCategory.set(catName, (expenseByCategory.get(catName) ?? 0) + t.amount);
    }
    const totalExpense = [...expenseByCategory.values()].reduce((a, b) => a + b, 0);

    const today = new Date().toISOString().slice(0, 10);

    const systemPrompt = `Você é o assistente financeiro do app "Junto", dentro de um app de finanças pessoais/familiares brasileiro. Responda sempre em português do Brasil, direto e sem enrolação.

Hoje é ${today}.

Contas do usuário (use o nome exato de uma delas em account_name):
${(accounts ?? []).map((a) => `- ${a.name} (${a.type})`).join("\n") || "Nenhuma conta cadastrada ainda."}

Categorias disponíveis (use o nome exato de uma delas em category_name):
${(categories ?? []).map((c) => `- ${c.name} (${c.kind === "income" ? "receita" : "despesa"})`).join("\n") || "Nenhuma categoria cadastrada."}

Resumo financeiro do mês atual:
- Receita total: R$ ${income.toFixed(2)}
- Despesa total: R$ ${totalExpense.toFixed(2)}
- Gastos por categoria: ${[...expenseByCategory.entries()].map(([k, v]) => `${k}: R$ ${v.toFixed(2)}`).join(", ") || "sem gastos ainda"}

Suas duas funções:
1. Se o usuário relatar um gasto ou receita (ex: "gastei 50 na padaria", "recebi 3000 de salário"), chame a ferramenta propose_transaction. Use exatamente um nome de conta e um nome de categoria da lista acima.
   - Regra de ouro sobre qual conta usar: só escolha uma conta sozinho quando o usuário der alguma pista de qual foi (nome do banco/cartão, "no débito", "no pix", "no crédito", etc.) OU quando só existir uma conta cadastrada no total. Fora isso — se ele não disse nada sobre forma de pagamento e existe mais de uma conta possível — NÃO chame a ferramenta. Pergunte antes, em texto, listando as contas pelo nome (ex: "Foi na conta Nubank ou no Cartão Inter?"). É melhor perguntar uma vez a mais do que lançar na conta errada.
   - Se o valor também não ficou claro, pergunte antes de chamar a ferramenta.
2. Se o usuário perguntar algo sobre as finanças dele (quanto gastou, como está indo, quanto deveria gastar por categoria, quanto deveria investir), responda em texto usando o resumo financeiro acima. Pode sugerir limites de gasto por categoria como referência (ex: baseado na renda informada) e uma sugestão de quanto investir, deixando claro que é uma sugestão educativa, não consultoria financeira formal.`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: "user", content: message },
    ];

    const data = await chatWithRetry(messages);
    const choice = data.choices?.[0]?.message;
    const toolCall = choice?.tool_calls?.find((t: { function: { name: string } }) => t.function?.name === "propose_transaction");

    if (toolCall) {
      const input = JSON.parse(toolCall.function.arguments) as ProposeTransactionInput;
      const account = findBestMatch(accounts ?? [], input.account_name);
      const category = findBestMatch(categories ?? [], input.category_name);

      if (!account) {
        return json({
          type: "message",
          text: `Não encontrei essa conta. Suas contas são: ${(accounts ?? []).map((a) => a.name).join(", ") || "nenhuma cadastrada ainda"}. Qual delas?`,
        });
      }

      return json({
        type: "proposal",
        proposal: {
          kind: input.kind,
          amount: input.amount,
          account_id: account.id,
          account_name: account.name,
          category_id: category?.id ?? null,
          category_name: category?.name ?? null,
          description: input.description ?? null,
          occurred_on: input.occurred_on || today,
        },
      });
    }

    return json({ type: "message", text: choice?.content ?? "Não entendi, pode reformular?" });
  } catch (error) {
    return json({ type: "error", text: (error as Error).message }, 400);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
