import type { Category, RecurringBill, Transaction, TransactionKind } from "@/types/database";

export interface CategoryBreakdownRow {
  categoryId: string;
  paid: number;
  pending: number;
  amount: number;
  category: Category | undefined;
}

// Soma o que já foi pago/recebido (lançamentos) com o que ainda está previsto
// (contas fixas que ainda não foram marcadas), por categoria — assim uma
// conta fixa categorizada aparece aqui mesmo antes de ser paga.
export function categoryBreakdown(
  kind: TransactionKind,
  periodTransactions: Transaction[],
  unpaidBills: RecurringBill[],
  categoryName: (id: string | null) => Category | undefined,
): CategoryBreakdownRow[] {
  const totals = new Map<string, { paid: number; pending: number }>();
  for (const t of periodTransactions) {
    if (t.kind !== kind) continue;
    const key = t.category_id ?? "sem-categoria";
    const entry = totals.get(key) ?? { paid: 0, pending: 0 };
    entry.paid += t.amount;
    totals.set(key, entry);
  }
  for (const bill of unpaidBills) {
    if (bill.kind !== kind) continue;
    const key = bill.category_id ?? "sem-categoria";
    const entry = totals.get(key) ?? { paid: 0, pending: 0 };
    entry.pending += bill.estimated_amount;
    totals.set(key, entry);
  }
  return [...totals.entries()]
    .map(([categoryId, { paid, pending }]) => ({
      categoryId,
      paid,
      pending,
      amount: paid + pending,
      category: categoryId === "sem-categoria" ? undefined : categoryName(categoryId),
    }))
    .sort((a, b) => b.amount - a.amount);
}
