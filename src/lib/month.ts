export const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function currentYearMonth(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = month - 1 + delta;
  const newYear = year + Math.floor(zeroBased / 12);
  const newMonth = ((zeroBased % 12) + 12) % 12;
  return { year: newYear, month: newMonth + 1 };
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function isSameOrAfterToday(year: number, month: number, day: number): boolean {
  const today = new Date();
  const target = new Date(year, month - 1, day);
  today.setHours(0, 0, 0, 0);
  return target.getTime() >= today.getTime();
}

function monthIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}

export function installmentNumber(startYear: number, startMonth: number, year: number, month: number): number {
  return monthIndex(year, month) - monthIndex(startYear, startMonth) + 1;
}
