-- Junto Finanças — contas fixas passam a aceitar receita também (ex: aluguel
-- que você recebe), não só despesa.
-- Rode depois de 0001_init.sql e 0002_recurring_bills.sql.

alter table recurring_bills
  add column kind text not null default 'expense' check (kind in ('income', 'expense'));

-- A partir daqui, toda conta fixa nova precisa dizer explicitamente se é
-- despesa ou receita (o app sempre manda isso) — o default acima é só para
-- não quebrar linhas já existentes.
alter table recurring_bills alter column kind drop default;
