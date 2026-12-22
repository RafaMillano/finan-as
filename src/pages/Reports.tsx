import { useMemo, useState } from "react";
import { PiggyBank } from "lucide-react";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { useRecurringBills } from "@/contexts/RecurringBillsContext";
import { Card } from "@/components/ui/Card";
import { CategoryBreakdownCard } from "@/components/CategoryBreakdownCard";
import { formatCurrency } from "@/lib/format";
import { currentYearMonth, monthKey as toMonthKey, MONTH_NAMES } from "@/lib/month";
import { unpaidBillsForMonth } from "@/lib/recurring-bills";
import { categoryBreakdown } from "@/lib/category-breakdown";
import { earliestDataMonth, monthsForPeriod, REPORT_PERIODS, type ReportPeriod } from "@/lib/report-period";

export function Reports() {
  const { loading, categories, transactions } = useFinanceData();
  const { bills, payments } = useRecurringBills();
  const [period, setPeriod] = useState<ReportPeriod>("3m");

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c]));
    return (categoryId: string | null) => (categoryId ? map.get(categoryId) : undefined);
  }, [categories]);

  const { year: curYear, month: curMonth } = currentYearMonth();

  const months = useMemo(() => {
    const earliest = earliestDataMonth(transactions, bills, curYear, curMonth);
    return monthsForPeriod(period, curYear, curMonth, earliest);
  }, [period, transactions, bills, curYear, curMonth]);

  const periodTransactions = useMemo(() => {
    const keys = new Set(months.map((m) => toMonthKey(m.year, m.month)));
    return transactions.filter((t) => keys.has(t.occurred_on.slice(0, 7)));
  }, [transactions, months]);

  const periodUnpaidBills = useMemo(
    () => months.flatMap((m) => unpaidBillsForMonth(bills, payments, m.year, m.month)),
    [months, bills, payments],
  );

  const expensesByCategory = useMemo(
    () => categoryBreakdown("expense", periodTransactions, periodUnpaidBills, categoryName),
    [periodTransactions, periodUnpaidBills, categoryName],
  );

  const incomeByCategory = useMemo(
    () => categoryBreakdown("income", periodTransactions, periodUnpaidBills, categoryName),
    [periodTransactions, periodUnpaidBills, categoryName],
  );

  const totalIncome = periodTransactions.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = periodTransactions.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0);

  const monthly = useMemo(() => {
    return months.map((m) => {
      const key = toMonthKey(m.year, m.month);
      const income = transactions
        .filter((t) => t.kind === "income" && t.occurred_on.startsWith(key))
        .reduce((s, t) => s + t.amount, 0);
      const expense = transactions
        .filter((t) => t.kind === "expense" && t.occurred_on.startsWith(key))
        .reduce((s, t) => s + t.amount, 0);
      return { ...m, income, expense };
    });
  }, [months, transactions]);

  // Mesmo escolhendo "Tudo", mostra só os últimos 24 meses na evolução — o
  // total e as categorias continuam somando o período inteiro.
  const visibleMonthly = monthly.slice(-24);
  const maxMonthly = Math.max(1, ...visibleMonthly.flatMap((m) => [m.income, m.expense]));

  if (loading) return <p className="text-sm text-[var(--color-text-muted)]">Carregando...</p>;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-[var(--color-text)]">Relatórios</h1>

      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-[var(--color-border)] p-1 text-xs">
        {REPORT_PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium transition ${
              period === p.key ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <Card
        className="relative overflow-hidden border-none text-white"
        style={{ background: "linear-gradient(135deg, var(--gradient-start), var(--gradient-end))" }}
      >
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
        <div className="relative grid grid-cols-3 gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-wide opacity-75">Entradas</p>
            <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(totalIncome)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide opacity-75">Saídas</p>
            <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(totalExpense)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide opacity-75">Saldo</p>
            <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(totalIncome - totalExpense)}</p>
          </div>
        </div>
      </Card>

      {visibleMonthly.length > 1 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Evolução mensal</h2>
          <Card className="flex flex-col gap-3">
            {visibleMonthly.map((m) => (
              <div key={toMonthKey(m.year, m.month)} className="flex items-center gap-2 text-[11px]">
                <span className="w-12 shrink-0 text-[var(--color-text-muted)]">
                  {MONTH_NAMES[m.month - 1].slice(0, 3)}/{String(m.year).slice(2)}
                </span>
                <div className="flex flex-1 flex-col gap-1">
                  <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10">
                    <div
                      className="h-1.5 rounded-full"
                      style={{ width: `${(m.income / maxMonthly) * 100}%`, background: "var(--color-income)" }}
                    />
                  </div>
                  <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10">
                    <div
                      className="h-1.5 rounded-full"
                      style={{ width: `${(m.expense / maxMonthly) * 100}%`, background: "var(--color-expense)" }}
                    />
                  </div>
                </div>
                <span
                  className="w-20 shrink-0 text-right tabular-nums font-medium"
                  style={{ color: m.income - m.expense >= 0 ? "var(--color-income)" : "var(--color-expense)" }}
                >
                  {formatCurrency(m.income - m.expense)}
                </span>
              </div>
            ))}
          </Card>
        </div>
      )}

      <div>
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Gastos por categoria</h2>
        <CategoryBreakdownCard
          rows={expensesByCategory}
          kind="expense"
          emptyIcon={PiggyBank}
          emptyTitle="Nenhum gasto no período"
          emptyDescription="Seus gastos por categoria aparecem aqui."
        />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Receitas por categoria</h2>
        <CategoryBreakdownCard
          rows={incomeByCategory}
          kind="income"
          emptyIcon={PiggyBank}
          emptyTitle="Nenhuma receita no período"
          emptyDescription="Suas receitas por categoria aparecem aqui."
        />
      </div>
    </div>
  );
}
