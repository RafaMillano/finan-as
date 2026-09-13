-- Junto Finanças — schema inicial (Fase 1)
-- Rode este arquivo no SQL Editor do seu projeto Supabase (ou via `supabase db push`).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default substr(md5(random()::text), 1, 8),
  created_at timestamptz not null default now()
);

create table family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  unique (family_id, user_id)
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  color text not null default '#64748b',
  created_at timestamptz not null default now()
);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  owner_id uuid not null references family_members(id) on delete cascade,
  name text not null,
  type text not null check (type in ('carteira', 'conta_corrente', 'poupanca', 'cartao_credito', 'investimento')),
  color text not null default '#0f766e',
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  initial_balance numeric(14, 2) not null default 0,
  created_at timestamptz not null default now()
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  member_id uuid not null references family_members(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  description text,
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index on family_members (user_id);
create index on categories (family_id);
create index on accounts (family_id);
create index on accounts (owner_id);
create index on transactions (family_id);
create index on transactions (account_id);
create index on transactions (occurred_on);

-- ---------------------------------------------------------------------------
-- Funções auxiliares (security definer, seguem o mesmo padrão do La Verna)
-- ---------------------------------------------------------------------------

create or replace function my_family_ids()
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select family_id from family_members where user_id = auth.uid();
$$;

create or replace function my_member_id(p_family_id uuid)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select id from family_members where family_id = p_family_id and user_id = auth.uid();
$$;

-- Cria uma família nova, a categoria padrão e o registro de owner, tudo atômico.
create or replace function create_family(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_family_id uuid;
begin
  insert into families (name) values (p_name) returning id into v_family_id;

  insert into family_members (family_id, user_id, display_name, role)
    values (v_family_id, auth.uid(), p_display_name, 'owner');

  insert into categories (family_id, name, kind, color) values
    (v_family_id, 'Salário', 'income', '#15803d'),
    (v_family_id, 'Outras receitas', 'income', '#65a30d'),
    (v_family_id, 'Moradia', 'expense', '#dc2626'),
    (v_family_id, 'Alimentação', 'expense', '#ea580c'),
    (v_family_id, 'Transporte', 'expense', '#d97706'),
    (v_family_id, 'Saúde', 'expense', '#0891b2'),
    (v_family_id, 'Lazer', 'expense', '#7c3aed'),
    (v_family_id, 'Outros gastos', 'expense', '#64748b');

  return v_family_id;
end;
$$;

-- Entra em uma família existente via código de convite.
create or replace function join_family(p_invite_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_family_id uuid;
begin
  select id into v_family_id from families where invite_code = p_invite_code;

  if v_family_id is null then
    raise exception 'Código de convite inválido';
  end if;

  insert into family_members (family_id, user_id, display_name, role)
    values (v_family_id, auth.uid(), p_display_name, 'member')
    on conflict (family_id, user_id) do nothing;

  return v_family_id;
end;
$$;

grant execute on function my_family_ids() to authenticated;
grant execute on function my_member_id(uuid) to authenticated;
grant execute on function create_family(text, text) to authenticated;
grant execute on function join_family(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table families enable row level security;
alter table family_members enable row level security;
alter table categories enable row level security;
alter table accounts enable row level security;
alter table transactions enable row level security;

-- families: só leitura direta; criação/entrada só via RPC (security definer).
create policy "families_select" on families
  for select using (id in (select my_family_ids()));

-- family_members: cada um vê os membros das famílias em que está, e pode
-- atualizar o próprio nome de exibição.
create policy "family_members_select" on family_members
  for select using (
    user_id = auth.uid() or family_id in (select my_family_ids())
  );

create policy "family_members_update_self" on family_members
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- categories: compartilhadas dentro da família (taxonomia, não é dado sensível).
create policy "categories_select" on categories
  for select using (family_id in (select my_family_ids()));

create policy "categories_insert" on categories
  for insert with check (family_id in (select my_family_ids()));

create policy "categories_update" on categories
  for update using (family_id in (select my_family_ids()));

create policy "categories_delete" on categories
  for delete using (family_id in (select my_family_ids()));

-- accounts: visível para o dono, ou para a família toda se marcada "shared".
-- Só o dono pode criar/editar/apagar a própria conta.
create policy "accounts_select" on accounts
  for select using (
    family_id in (select my_family_ids())
    and (visibility = 'shared' or owner_id = my_member_id(family_id))
  );

create policy "accounts_insert" on accounts
  for insert with check (
    family_id in (select my_family_ids())
    and owner_id = my_member_id(family_id)
  );

create policy "accounts_update" on accounts
  for update using (owner_id = my_member_id(family_id));

create policy "accounts_delete" on accounts
  for delete using (owner_id = my_member_id(family_id));

-- transactions: visíveis se a conta associada for visível; só quem lançou
-- pode editar/apagar o próprio lançamento.
create policy "transactions_select" on transactions
  for select using (
    family_id in (select my_family_ids())
    and account_id in (
      select id from accounts
      where accounts.visibility = 'shared' or accounts.owner_id = my_member_id(accounts.family_id)
    )
  );

create policy "transactions_insert" on transactions
  for insert with check (
    family_id in (select my_family_ids())
    and member_id = my_member_id(family_id)
  );

create policy "transactions_update" on transactions
  for update using (member_id = my_member_id(family_id));

create policy "transactions_delete" on transactions
  for delete using (member_id = my_member_id(family_id));
