import { installmentNumber } from "@/lib/month";
import type { BillPayment, RecurringBill } from "@/types/database";

// Número da ocorrência (1ª, 2ª...) de uma conta fixa num mês, já considerando
// o intervalo (mensal, a cada 2 meses, trimestral...). null = esse mês não é
// uma ocorrência dela.
export function billOccurrenceNumber(bill: RecurringBill, year: number, month: number): number | null {
  const interval = bill.interval_months || 1;
  const rawDiff = installmentNumber(bill.start_year, bill.start_month, year, month) - 1;
  if (rawDiff < 0 || rawDiff % interval !== 0) return null;
  return rawDiff / interval + 1;
}

// Uma conta fixa "vale" num mês se esse mês é uma das ocorrências dela (sem
// total de parcelas = vale pra sempre a partir do início).
export function billAppliesInMonth(bill: RecurringBill, year: number, month: number): boolean {
  const occurrence = billOccurrenceNumber(bill, year, month);
  return occurrence !== null && (!bill.total_installments || occurrence <= bill.total_installments);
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
