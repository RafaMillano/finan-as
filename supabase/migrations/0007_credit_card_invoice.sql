-- Junto Finanças — dia de vencimento da fatura, para cartões de crédito.
-- Rode depois de 0006_optional_account.sql.

alter table accounts add column invoice_due_day smallint check (invoice_due_day between 1 and 31);
