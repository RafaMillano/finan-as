-- Junto Finanças — contas fixas (aluguel, energia, água, assinaturas...)
-- Rode depois de 0001_init.sql.

create table recurring_bills (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  name text not null,
  estimated_amount numeric(14, 2) not null check (estimated_amount > 0),
  due_day smallint not null check (due_day between 1 and 31),
  -- Parcelamento (ex: celular em 10x). NULL = conta fixa indefinida (aluguel, assinatura).
  total_installments smallint check (total_installments > 0),
  start_year smallint not null default extract(year from current_date),
  start_month smallint not null default extract(month from current_date) check (start_month between 1 and 12),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Um registro por mês pago. A ausência de registro para um (bill, ano, mês)
-- significa "ainda não pago" — não precisamos gerar linhas "pendentes".
create table bill_payments (
  id uuid primary key default gen_random_uuid(),
  recurring_bill_id uuid not null references recurring_bills(id) on delete cascade,
  family_id uuid not null references families(id) on delete cascade,
  year smallint not null,
  month smallint not null check (month between 1 and 12),
  amount numeric(14, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  transaction_id uuid not null references transactions(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (recurring_bill_id, year, month)
);

create index on recurring_bills (family_id);
create index on recurring_bills (account_id);
create index on bill_payments (recurring_bill_id);
create index on bill_payments (family_id, year, month);

alter table recurring_bills enable row level security;
alter table bill_payments enable row level security;

-- Mesma regra de visibilidade/posse das contas: uma conta fixa segue a
-- visibilidade da conta bancária a que está associada, e só o dono da conta
-- pode criar/editar/apagar a conta fixa.
create policy "recurring_bills_select" on recurring_bills
  for select using (
    family_id in (select my_family_ids())
    and account_id in (
      select id from accounts
      where accounts.visibility = 'shared' or accounts.owner_id = my_member_id(accounts.family_id)
    )
  );

create policy "recurring_bills_insert" on recurring_bills
  for insert with check (
    family_id in (select my_family_ids())
    and account_id in (select id from accounts where accounts.owner_id = my_member_id(accounts.family_id))
  );

create policy "recurring_bills_update" on recurring_bills
  for update using (
    account_id in (select id from accounts where accounts.owner_id = my_member_id(accounts.family_id))
  );

create policy "recurring_bills_delete" on recurring_bills
  for delete using (
    account_id in (select id from accounts where accounts.owner_id = my_member_id(accounts.family_id))
  );

create policy "bill_payments_select" on bill_payments
  for select using (
    recurring_bill_id in (select id from recurring_bills)
  );

create policy "bill_payments_insert" on bill_payments
  for insert with check (
    recurring_bill_id in (
      select rb.id from recurring_bills rb
      join accounts a on a.id = rb.account_id
      where a.owner_id = my_member_id(a.family_id)
    )
  );

create policy "bill_payments_delete" on bill_payments
  for delete using (
    recurring_bill_id in (
      select rb.id from recurring_bills rb
      join accounts a on a.id = rb.account_id
      where a.owner_id = my_member_id(a.family_id)
    )
  );
