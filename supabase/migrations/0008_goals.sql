-- Junto Finanças — caixinhas (metas de economia): "guardar pra trocar de carro",
-- "guardar pra viagem"... Não mexem no saldo das contas, são um controle à
-- parte (quanto já foi guardado x meta).
-- Rode depois de 0007_credit_card_invoice.sql.

create table goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  created_by uuid not null references family_members(id) on delete cascade,
  name text not null,
  color text not null default '#0f766e',
  target_amount numeric(14, 2) check (target_amount > 0),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table goal_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references goals(id) on delete cascade,
  family_id uuid not null references families(id) on delete cascade,
  member_id uuid not null references family_members(id) on delete cascade,
  kind text not null check (kind in ('deposito', 'retirada')),
  amount numeric(14, 2) not null check (amount > 0),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index on goals (family_id);
create index on goal_contributions (goal_id);
create index on goal_contributions (family_id);

alter table goals enable row level security;
alter table goal_contributions enable row level security;

-- Caixinhas são compartilhadas dentro da família (é uma meta do casal/família,
-- não de uma pessoa só) — mesmo padrão de "categories".
create policy "goals_select" on goals
  for select using (family_id in (select my_family_ids()));

create policy "goals_insert" on goals
  for insert with check (family_id in (select my_family_ids()) and created_by = my_member_id(family_id));

create policy "goals_update" on goals
  for update using (family_id in (select my_family_ids()));

create policy "goals_delete" on goals
  for delete using (family_id in (select my_family_ids()));

create policy "goal_contributions_select" on goal_contributions
  for select using (family_id in (select my_family_ids()));

create policy "goal_contributions_insert" on goal_contributions
  for insert with check (family_id in (select my_family_ids()) and member_id = my_member_id(family_id));

create policy "goal_contributions_delete" on goal_contributions
  for delete using (family_id in (select my_family_ids()));
