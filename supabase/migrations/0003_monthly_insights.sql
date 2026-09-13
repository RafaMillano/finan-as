-- Junto Finanças — análise proativa da IA (Fase 4)
-- Rode depois de 0001_init.sql e 0002_recurring_bills.sql.

-- Uma análise gerada por mês por família — evita gerar (e gastar cota da IA)
-- toda vez que alguém abre o Painel; só regenera quando pedido ou quando o
-- mês muda.
create table monthly_insights (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  year smallint not null,
  month smallint not null check (month between 1 and 12),
  content text not null,
  created_at timestamptz not null default now(),
  unique (family_id, year, month)
);

create index on monthly_insights (family_id, year, month);

alter table monthly_insights enable row level security;

-- Igual a categories: informação da família toda, não por dono de conta.
create policy "monthly_insights_select" on monthly_insights
  for select using (family_id in (select my_family_ids()));

create policy "monthly_insights_insert" on monthly_insights
  for insert with check (family_id in (select my_family_ids()));

create policy "monthly_insights_update" on monthly_insights
  for update using (family_id in (select my_family_ids()));
