import { installmentNumber } from "@/lib/month";
import type { BillPayment, RecurringBill } from "@/types/database";

// Uma conta fixa "vale" num mês se esse mês está dentro do intervalo de
// parcelas dela (sem total = vale pra sempre a partir do início).
export function billAppliesInMonth(bill: RecurringBill, year: number, month: number): boolean {
  const installment = installmentNumber(bill.start_year, bill.start_month, year, month);
  return installment >= 1 && (!bill.total_installments || installment <= bill.total_installments);
}

export function isBillPaidInMonth(bill: RecurringBill, payments: BillPayment[], year: number, month: number): boolean {
  return payments.some((p) => p.recurring_bill_id === bill.id && p.year === year && p.month === month);
}

export function unpaidBillsForMonth(
  bills: RecurringBill[],
  payments: BillPayment[],
  year: number,
  month: number,
): RecurringBill[] {
  return bills.filter((bill) => billAppliesInMonth(bill, year, month) && !isBillPaidInMonth(bill, payments, year, month));
}
