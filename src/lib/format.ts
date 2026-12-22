export function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// Lê o texto de um <CurrencyInput> ("1.234,56") e devolve o número.
export function parseCurrencyInput(raw: string): number {
  if (!raw) return 0;
  return Number(raw.replace(/\./g, "").replace(",", ".")) || 0;
}

// Formata um número para mostrar dentro de um <CurrencyInput> ("1234.5" -> "1.234,50").
export function formatCurrencyInput(value: number): string {
  if (!value) return "";
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
