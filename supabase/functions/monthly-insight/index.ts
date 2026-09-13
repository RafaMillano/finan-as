// Edge Function "monthly-insight" — análise financeira proativa (Fase 4).
//
// Gera (ou devolve do cache) uma análise em texto do mês: sugestão de limite
// de gasto por categoria com base na renda, sugestão de quanto investir, e um
// comentário rápido se algo estiver fora do padrão. Uma análise por família
// por mês fica salva em `monthly_insights` — só chama a IA de novo se `force`
// for passado ou se ainda não existir uma para o mês pedido.
//
// Mesmo padrão de auth/RLS da função `assistant` (token do usuário repassado).

import { createClient } from "npm:@supabase/supabase-js@2";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const MODEL = "gemini-flash-lite-latest";
const FALLBACK_MODEL = "gemini-3-flash-preview";
const MAX_TOKENS = 600;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function callGemini(model: string, messages: unknown[]): Promise<Response> {
  return fetch(GEMINI_BASE, {
    method: "POST",
    headers: { Authorization: `Bearer ${GEMINI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, max_tokens: MAX_TOKENS }),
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
    if (lastStatus !== 503) break;
  }
  if (lastStatus === 503) {
    const res = await callGemini(FALLBACK_MODEL, messages);
    if (res.ok) return res.json();
    lastStatus = res.status;
  }
  throw new Error(`Falha ao chamar o Gemini (status ${lastStatus}).`);
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY não configurada nos secrets da função.");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Sem sessão.");

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const now = new Date();
    const {
      year = now.getFullYear(),
      month = now.getMonth() + 1,
      force = false,
    } = (await req.json().catch(() => ({}))) as { year?: number; month?: number; force?: boolean };

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Sessão inválida.");

    const { data: membership } = await supabase
      .from("family_members")
      .select("id, family_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (!membership) throw new Error("Usuário sem família ativa.");

    if (!force) {
      const { data: cached } = await supabase
        .from("monthly_insights")
        .select("content")
        .eq("family_id", membership.family_id)
        .eq("year", year)
        .eq("month", month)
        .maybeSingle();
      if (cached) return json({ content: cached.content, cached: true });
    }

    const key = monthKey(year, month);
    const [{ data: categories }, { data: monthTransactions }] = await Promise.all([
      supabase.from("categories").select("id, name, kind"),
      supabase.from("transactions").select("kind, amount, category_id, occurred_on").gte("occurred_on", `${key}-01`).lt(
        "occurred_on",
        monthKey(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1) + "-01",
      ),
    ]);

    const income = (monthTransactions ?? []).filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
    const expenseByCategory = new Map<string, number>();
    for (const t of monthTransactions ?? []) {
      if (t.kind !== "expense") continue;
      const catName = categories?.find((c) => c.id === t.category_id)?.name ?? "Sem categoria";
      expenseByCategory.set(catName, (expenseByCategory.get(catName) ?? 0) + t.amount);
    }
    const totalExpense = [...expenseByCategory.values()].reduce((a, b) => a + b, 0);

    if (income === 0 && totalExpense === 0) {
      const content = "Ainda não tem lançamentos suficientes este mês pra eu sugerir alguma coisa útil. Lança uns gastos e receitas primeiro.";
      await supabase.from("monthly_insights").upsert(
        { family_id: membership.family_id, year, month, content },
        { onConflict: "family_id,year,month" },
      );
      return json({ content, cached: false });
    }

    const prompt = `Você é o assistente financeiro do app "Junto". Analise o mês abaixo e escreva uma recomendação curta e prática em português do Brasil (no máximo uns 6-8 linhas, sem markdown, direto ao ponto, tom de conselho de amigo que entende de finanças, não de banco).

Renda do mês: R$ ${income.toFixed(2)}
Gastos por categoria: ${[...expenseByCategory.entries()].map(([k, v]) => `${k}: R$ ${v.toFixed(2)}`).join(", ") || "nenhum gasto"}
Total gasto: R$ ${totalExpense.toFixed(2)}
Sobra (renda − gasto): R$ ${(income - totalExpense).toFixed(2)}

Inclua:
1. Um comentário rápido sobre a categoria que mais pesa no orçamento, se fizer sentido.
2. Uma sugestão de limite razoável pra 1-2 categorias que parecem altas em relação à renda (baseado numa lógica tipo 50/30/20 adaptada, mas não precisa citar a regra pelo nome).
3. Uma sugestão de quanto dá pra investir/guardar por mês, com base na sobra.
Deixe claro que é uma sugestão educativa, não consultoria financeira formal. Não repita os números que já estão acima como se fosse novidade, use-os pra embasar a recomendação.`;

    const data = await chatWithRetry([{ role: "user", content: prompt }]);
    const content: string = data.choices?.[0]?.message?.content ?? "Não consegui gerar uma análise agora. Tenta de novo mais tarde.";

    await supabase
      .from("monthly_insights")
      .upsert({ family_id: membership.family_id, year, month, content }, { onConflict: "family_id,year,month" });

    return json({ content, cached: false });
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
