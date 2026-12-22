import { monthKey, shiftMonth } from "@/lib/month";
import type { RecurringBill, Transaction } from "@/types/database";

export type ReportPeriod = "mes" | "3m" | "6m" | "ano" | "tudo";

export const REPORT_PERIODS: { key: ReportPeriod; label: string }[] = [
  { key: "mes", label: "Este mês" },
  { key: "3m", label: "3 meses" },
  { key: "6m", label: "6 meses" },
  { key: "ano", label: "Este ano" },
  { key: "tudo", label: "Tudo" },
];

function lastNMonths(curYear: number, curMonth: number, n: number) {
  const months: { year: number; month: number }[] = [];
  for (let i = n - 1; i >= 0; i--) months.push(shiftMonth(curYear, curMonth, -i));
  return months;
}

// Mais antigo entre o 1º lançamento e o início da conta fixa mais antiga —
// usado só pela opção "Tudo". Sem nenhum dado, cai no mês atual.
export function earliestDataMonth(
  transactions: Transaction[],
  bills: RecurringBill[],
  curYear: number,
  curMonth: number,
): { year: number; month: number } {
  let earliestKey = monthKey(curYear, curMonth);
  let result = { year: curYear, month: curMonth };

  for (const t of transactions) {
    const key = t.occurred_on.slice(0, 7);
    if (key < earliestKey) {
      earliestKey = key;
      const [y, m] = key.split("-").map(Number);
      result = { year: y, month: m };
    }
  }
  for (const b of bills) {
    const key = monthKey(b.start_year, b.start_month);
    if (key < earliestKey) {
      earliestKey = key;
      result = { year: b.start_year, month: b.start_month };
    }
  }
  return result;
}

export function monthsForPeriod(
  period: ReportPeriod,
  curYear: number,
  curMonth: number,
  earliest: { year: number; month: number },
): { year: number; month: number }[] {
  if (period === "mes") return [{ year: curYear, month: curMonth }];
  if (period === "3m") return lastNMonths(curYear, curMonth, 3);
  if (period === "6m") return lastNMonths(curYear, curMonth, 6);
  if (period === "ano") {
    const months: { year: number; month: number }[] = [];
    for (let m = 1; m <= curMonth; m++) months.push({ year: curYear, month: m });
    return months;
  }

  // "tudo" — limitado a 240 meses (20 anos) por segurança.
  const months: { year: number; month: number }[] = [];
  let cur = earliest;
  const endKey = monthKey(curYear, curMonth);
  let guard = 0;
  while (monthKey(cur.year, cur.month) <= endKey && guard < 240) {
    months.push(cur);
    cur = shiftMonth(cur.year, cur.month, 1);
    guard++;
  }
  return months.length > 0 ? months : [{ year: curYear, month: curMonth }];
}
