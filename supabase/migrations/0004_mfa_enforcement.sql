-- Junto Finanças — reforço de segurança para verificação em duas etapas
-- Rode depois de 0001_init.sql.
--
-- Até aqui, o código de 2FA só bloqueava a TELA do app — alguém com a senha
-- vazada e acesso direto à API do Supabase (sem passar pelo app) ainda
-- conseguiria ler os dados, porque as políticas de RLS não olhavam pro nível
-- de autenticação da sessão.
--
-- `my_family_ids()` e `my_member_id()` são o único ponto por onde passa o
-- acesso a família/contas/categorias/lançamentos/contas fixas/análises — são
-- chamadas de dentro de toda política de RLS dessas tabelas. Reforçando só
-- essas duas funções, o reforço vale pro sistema inteiro, sem precisar tocar
-- em cada tabela de novo.
--
-- Regra: quem TEM um fator de verificação em duas etapas confirmado só acessa
-- com a sessão em aal2 (ou seja, com o código já verificado nesta sessão).
-- Quem nunca ativou a verificação continua acessando normalmente (aal1 já
-- basta) — não muda nada pra quem não ativou.

create or replace function my_family_ids()
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select family_id from family_members
  where user_id = auth.uid()
    and (
      auth.jwt()->>'aal' = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors
        where auth.mfa_factors.user_id = auth.uid() and status = 'verified'
      )
    );
$$;

create or replace function my_member_id(p_family_id uuid)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select id from family_members
  where family_id = p_family_id and user_id = auth.uid()
    and (
      auth.jwt()->>'aal' = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors
        where auth.mfa_factors.user_id = auth.uid() and status = 'verified'
      )
    );
$$;
