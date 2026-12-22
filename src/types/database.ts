export type TransactionKind = "income" | "expense";
export type AccountType = "carteira" | "conta_corrente" | "poupanca" | "cartao_credito" | "investimento";
export type Visibility = "private" | "shared";
export type MemberRole = "owner" | "member";

export interface Family {
  id: string;
  name: string;
  invite_code: string;
  created_at: string;
}

export interface FamilyMember {
  id: string;
  family_id: string;
  user_id: string;
  display_name: string;
  role: MemberRole;
  created_at: string;
}

export interface Category {
  id: string;
  family_id: string;
  name: string;
  kind: TransactionKind;
  color: string;
  created_at: string;
}

export interface Account {
  id: string;
  family_id: string;
  owner_id: string;
  name: string;
  type: AccountType;
  color: string;
  visibility: Visibility;
  initial_balance: number;
  invoice_due_day: number | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  family_id: string;
  account_id: string | null;
  category_id: string | null;
  member_id: string;
  kind: TransactionKind;
  amount: number;
  description: string | null;
  occurred_on: string;
  created_at: string;
}

export interface RecurringBill {
  id: string;
  family_id: string;
  account_id: string | null;
  created_by: string;
  category_id: string | null;
  name: string;
  kind: TransactionKind;
  estimated_amount: number;
  due_day: number;
  total_installments: number | null;
  interval_months: number;
  start_year: number;
  start_month: number;
  active: boolean;
  created_at: string;
}

export type GoalContributionKind = "deposito" | "retirada";

export interface Goal {
  id: string;
  family_id: string;
  created_by: string;
  name: string;
  color: string;
  target_amount: number | null;
  archived: boolean;
  created_at: string;
}

export interface GoalContribution {
  id: string;
  goal_id: string;
  family_id: string;
  member_id: string;
  kind: GoalContributionKind;
  amount: number;
  occurred_on: string;
  created_at: string;
}

export interface BillPayment {
  id: string;
  recurring_bill_id: string;
  family_id: string;
  year: number;
  month: number;
  amount: number;
  paid_on: string;
  transaction_id: string;
  created_at: string;
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  carteira: "Carteira",
  conta_corrente: "Conta corrente",
  poupanca: "Poupança",
  cartao_credito: "Cartão de crédito",
  investimento: "Investimento",
};
