-- Junto Finanças — intervalo da conta fixa (mensal, a cada 2 meses,
-- trimestral, semestral, anual...). Rode depois de 0008_goals.sql.

alter table recurring_bills
  add column interval_months smallint not null default 1 check (interval_months > 0);
