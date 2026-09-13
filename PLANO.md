# Roadmap

## Fase 1 — Fundação (feito)

- Auth por e-mail/senha (Supabase Auth).
- Criar família ou entrar via código de convite.
- Contas (carteira, conta corrente, poupança, cartão, investimento) com dono e
  visibilidade privada/compartilhada.
- Lançamentos manuais de receita/despesa, por categoria.
- Painel: saldo total, gastos por categoria no mês, últimos lançamentos.
- Painel navegável mês a mês (setas ◀ ▶), incluindo meses passados — não só o
  mês atual.
- Visual: fontes Manrope (números/títulos) + Inter (corpo), cards com sombra
  suave e ícones por tipo de conta/categoria, hero com gradiente e leve brilho
  decorativo, nav inferior com destaque de aba ativa, feedback de toque
  (escala) em botões e cards clicáveis, estados vazios com ícone + texto.
- Identidade visual: logo própria (duas formas sobrepostas no gradiente da
  marca, `src/components/Logo.tsx`), aplicada no login, no cabeçalho do app,
  no favicon e nos ícones do PWA (`public/pwa-192.png`, `public/pwa-512.png`
  — antes eram referências quebradas no manifest, ninguém tinha gerado os
  arquivos de verdade).
- **Estado compartilhado entre telas** (`FinanceDataContext`,
  `RecurringBillsContext`): antes cada tela chamava seu próprio hook com
  estado isolado, então lançar algo pelo Assistente não atualizava o saldo no
  Painel até dar F5. Agora é um Provider único por cima do app inteiro — toda
  tela lê e escreve no mesmo estado, atualização é imediata.

## Fase 2 — Assistente de IA (feito)

O diferencial do produto: lançar e entender as finanças conversando, não
preenchendo formulário.

- Aba "Assistente" com chat de texto e voz (Web Speech API, com fallback
  silencioso em navegadores sem suporte).
- Edge Function (`supabase/functions/assistant`) chama o Gemini (nível
  gratuito, endpoint compatível com OpenAI — mesmo padrão do La Verna) com os
  dados reais da família (contas, categorias, resumo do mês) e decide entre:
  propor um lançamento estruturado, ou responder uma pergunta em texto usando
  esses dados.
  - Ex: "gastei 50 na padaria no cartão" → propõe o lançamento.
  - Ex: "quanto gastei com mercado esse mês?" → responde com base no resumo.
- Todo lançamento sugerido pela IA passa por uma confirmação (card com os
  campos, botão confirmar/cancelar) antes de gravar — nunca salva direto.
- Se a IA não tiver certeza da conta/categoria (ex: mais de um cartão), ela
  pergunta em vez de chutar — regra explícita no prompt: só escolhe sozinha
  quando o usuário deu alguma pista (nome do banco, "no débito", "no pix",
  "no crédito") ou quando só existe uma conta possível.
- Modelo principal é o `gemini-flash-lite-latest` — o mais rápido do catálogo
  do Gemini, com `gemini-3-flash-preview` como plano B se o lite estiver
  sobrecarregado (503). Como toda proposta passa por confirmação do usuário,
  um erro ocasional é pego ali mesmo, então não compensa pagar em latência
  por um modelo mais "inteligente" nessa tarefa. Resposta limitada a 400
  tokens (respostas curtas geram mais rápido) e as consultas ao banco rodam
  em paralelo com a checagem de sessão, não em sequência.
- Campo "Lançar com IA" direto no Painel (topo da tela inicial) — não precisa
  entrar na aba Assistente para lançar algo rápido. Estado da conversa é
  compartilhado (`AssistantContext`) entre esse campo rápido e a aba
  Assistente: o que você manda de um lado aparece no histórico do outro.

## Fase 3 — Contas fixas (feito)

Aba "Fixas": aluguel, água, energia, assinaturas — tudo que se repete todo mês.

- Cadastro de conta fixa: nome, valor estimado, dia de vencimento, conta que
  paga, categoria.
- Por mês, cada conta fixa mostra status **Pago** / **Pendente** / **Atrasado**
  (atrasado = passou do dia de vencimento e ainda não foi pago, só no mês
  atual — meses passados não marcados ficam só "não pago", sem alarde).
- "Marcar como pago" pede o valor (pré-preenchido com o estimado, editável —
  água e luz variam) e a data, e **cria uma transação de verdade** — não é um
  checklist separado, então o saldo e os gastos por categoria já contam esse
  pagamento automaticamente. "Desfazer" remove a transação junto.
- **Parcelamento** (ex: celular em 10x): campo opcional "número de parcelas"
  ao cadastrar. A conta fixa só aparece nos meses dentro da janela de
  parcelas (calculado a partir do mês de criação) e mostra "Parcela 3/10" —
  depois da última parcela, some da lista sozinha, sem precisar apagar nada.
- Painel mostra um card-resumo ("2 de 3 pagas · 1 atrasada") sempre do mês
  atual, que leva direto pra aba Fixas — é o lembrete visual do que falta
  pagar. Não manda notificação push (ver decisão abaixo).

## Fase 4 — Análise e recomendações proativas (feito)

- Card "Análise da IA" no Painel: gera sozinho (sem precisar perguntar) uma
  recomendação curta pro mês — categoria que mais pesa, sugestão de limite
  pra 1-2 categorias altas em relação à renda, e quanto dá pra investir com
  a sobra. Edge Function nova (`supabase/functions/monthly-insight`), mesmo
  modelo/padrão da `assistant`.
- **Cache por mês** (tabela `monthly_insights`, uma linha por família/ano/mês):
  não gera de novo toda vez que alguém abre o Painel, só na primeira vez do
  mês ou quando a pessoa aperta "Atualizar" — evita gastar cota da IA à toa.
- **Alerta de categoria estourando o padrão**: calculado no próprio app (sem
  IA, sem custo) comparando o gasto do mês atual com a média dos últimos 3
  meses por categoria — se passar 30% acima, mostra um selo "X% acima da
  média" ao lado da categoria em "Gastos por categoria". Só aparece no mês
  corrente (mês passado já foi, não é mais um "alerta" acionável).

## Fase 5 — Cartão e metas

- Faturas de cartão de crédito: fechamento, parcelamento, fatura aberta vs. paga.
- Notificação push perto do vencimento de uma conta fixa (precisa de VAPID +
  service worker + algum agendador — o La Verna já tem VAPID configurado,
  dá pra usar de referência).
- Metas de economia com progresso.

## Fase 6 — Virar produto

- Integração bancária via Open Finance (ex: Pluggy) para importar transações.
- Convite de membros pela própria UI (hoje o código de convite é manual, via
  tabela `families` no Supabase).
- Assinatura/billing por família (Stripe), planos.
- Onboarding comercial, landing page pública.

## Decisões já tomadas (para não re-discutir a cada sessão)

- **Privacidade por conta, não por transação**: uma conta é privada ou
  compartilhada; todas as transações dentro dela herdam essa visibilidade.
  Evita ter que marcar visibilidade lançamento por lançamento.
- **Só o dono edita/apaga sua própria conta e seus próprios lançamentos.**
  Mesmo que a conta seja compartilhada (visível), só quem criou mexe nela.
- **Stack**: PWA (Vite + React + Supabase), não app nativo. Se o produto
  validar, embrulhar com Capacitor para publicar nas lojas reaproveitando o
  mesmo código, em vez de reescrever em React Native.
- **Sem integração bancária ainda** — lançamento manual ou por IA até validar
  o produto.
- **IA: Gemini (nível gratuito), não Claude** — decisão por custo: Gemini tem
  camada gratuita de verdade (sem cartão), mesmo provedor que o La Verna já
  usa. A Edge Function é isolada (`supabase/functions/assistant`), então dá
  pra trocar pra Claude depois sem redesenhar nada, se a qualidade incomodar
  no uso real (Claude tende a entender linguagem natural em português e fazer
  análise financeira de forma mais consistente, mas custa por uso).
- **Toda ação da IA que grava dado precisa de confirmação explícita do
  usuário** — nunca lança nada sozinha sem o usuário ver e confirmar antes.
  Perguntar em vez de adivinhar quando a conta/categoria não está clara.
- **Voz é complementar ao texto, não substituto** — transcrição cai no mesmo
  campo de texto (o usuário revisa/edita antes de enviar), não envia direto.
