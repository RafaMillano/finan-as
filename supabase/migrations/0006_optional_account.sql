-- Junto Finanças — lançamento e conta fixa deixam de exigir uma conta vinculada
-- (ex: um gasto avulso que você não quer rastrear por conta).
-- Rode depois de 0005_recurring_bill_kind.sql.

-- ---------------------------------------------------------------------------
-- transactions: account_id passa a ser opcional.
-- ---------------------------------------------------------------------------

alter table transactions alter column account_id drop not null;

drop policy "transactions_select" on transactions;
create policy "transactions_select" on transactions
  for select using (
    family_id in (select my_family_ids())
    and (
      (account_id is null and member_id = my_member_id(family_id))
      or account_id in (
        select id from accounts
        where accounts.visibility = 'shared' or accounts.owner_id = my_member_id(accounts.family_id)
      )
    )
  );

-- ---------------------------------------------------------------------------
-- recurring_bills: account_id passa a ser opcional. Como a posse de uma conta
-- fixa vinha só da conta bancária associada, precisamos de um dono explícito
-- (created_by) para quando não houver conta.
-- ---------------------------------------------------------------------------

alter table recurring_bills add column created_by uuid references family_members(id) on delete cascade;

update recurring_bills rb
  set created_by = a.owner_id
  from accounts a
  where a.id = rb.account_id and rb.created_by is null;

alter table recurring_bills alter column created_by set not null;

alter table recurring_bills alter column account_id drop not null;
alter table recurring_bills drop constraint recurring_bills_account_id_fkey;
alter table recurring_bills
  add constraint recurring_bills_account_id_fkey
  foreign key (account_id) references accounts(id) on delete set null;

drop policy "recurring_bills_select" on recurring_bills;
create policy "recurring_bills_select" on recurring_bills
  for select using (
    family_id in (select my_family_ids())
    and (
      (account_id is null and created_by = my_member_id(family_id))
      or account_id in (
        select id from accounts
        where accounts.visibility = 'shared' or accounts.owner_id = my_member_id(accounts.family_id)
      )
    )
  );

drop policy "recurring_bills_insert" on recurring_bills;
create policy "recurring_bills_insert" on recurring_bills
  for insert with check (
    family_id in (select my_family_ids())
    and created_by = my_member_id(family_id)
    and (
      account_id is null
      or account_id in (select id from accounts where accounts.owner_id = my_member_id(accounts.family_id))
    )
  );

drop policy "recurring_bills_update" on recurring_bills;
create policy "recurring_bills_update" on recurring_bills
  for update using (created_by = my_member_id(family_id));

drop policy "recurring_bills_delete" on recurring_bills;
create policy "recurring_bills_delete" on recurring_bills
  for delete using (created_by = my_member_id(family_id));

-- bill_payments: as policies de insert/delete juntavam com accounts, o que
-- bloqueava contas fixas sem conta. Agora usam created_by direto.
drop policy "bill_payments_insert" on bill_payments;
create policy "bill_payments_insert" on bill_payments
  for insert with check (
    recurring_bill_id in (select rb.id from recurring_bills rb where rb.created_by = my_member_id(rb.family_id))
  );

drop policy "bill_payments_delete" on bill_payments;
create policy "bill_payments_delete" on bill_payments
  for delete using (
    recurring_bill_id in (select rb.id from recurring_bills rb where rb.created_by = my_member_id(rb.family_id))
  );
