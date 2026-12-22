import { useMemo, useState } from "react";
import { AlertTriangle, BarChart3, CalendarClock, PiggyBank, Receipt, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { useRecurringBills } from "@/contexts/RecurringBillsContext";
import { useGoals } from "@/contexts/GoalsContext";
import { Card } from "@/components/ui/Card";
import { MonthNavigator } from "@/components/MonthNavigator";
import { QuickCapture } from "@/components/QuickCapture";
import { EmptyState } from "@/components/EmptyState";
import { AiInsightCard } from "@/components/AiInsightCard";
import { CategoryBreakdownCard } from "@/components/CategoryBreakdownCard";
import { formatCurrency, formatDate } from "@/lib/format";
import { ACCOUNT_TYPE_ICONS } from "@/lib/account-icon";
import { currentYearMonth, monthKey as toMonthKey, shiftMonth } from "@/lib/month";
import { unpaidBillsForMonth } from "@/lib/recurring-bills";
import { categoryBreakdown } from "@/lib/category-breakdown";

export function Dashboard() {
  const { members } = useFamily();
  const { loading, accounts, categories, transactions, balances, totalBalance } = useFinanceData();
  const { bills, payments } = useRecurringBills();
  const { goals, savedByGoal } = useGoals();
  const [{ year, month }, setViewedMonth] = useState(currentYearMonth());

  const memberName = useMemo(() => {
    const map = new Map(members.map((m) => [m.id, m.display_name]));
    return (memberId: string) => map.get(memberId) ?? "—";
  }, [members]);

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c]));
    return (categoryId: string | null) => (categoryId ? map.get(categoryId) : undefined);
  }, [categories]);

  const monthKey = toMonthKey(year, month);
  const monthTransactions = transactions.filter((t) => t.occurred_on.startsWith(monthKey));

  // Contas fixas que valem para o mês em tela (pela regra de parcelas) e que
  // ainda não foram marcadas como pagas/recebidas nesse mês.
  const unpaidBillsThisMonth = useMemo(
    () => unpaidBillsForMonth(bills, payments, year, month),
    [bills, payments, year, month],
  );

  const expensesByCategory = useMemo(
    () => categoryBreakdown("expense", monthTransactions, unpaidBillsThisMonth, categoryName),
    [monthTransactions, unpaidBillsThisMonth, categoryName],
  );

  const incomeByCategory = useMemo(
    () => categoryBreakdown("income", monthTransactions, unpaidBillsThisMonth, categoryName),
    [monthTransactions, unpaidBillsThisMonth, categoryName],
  );

  const monthIncome = monthTransactions.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthTransactions.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0);

  const previousMonth = useMemo(() => {
    const { year: y, month: m } = shiftMonth(year, month, -1);
    const key = toMonthKey(y, m);
    const prevTransactions = transactions.filter((t) => t.occurred_on.startsWith(key));
    return {
      income: prevTransactions.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0),
      expense: prevTransactions.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0),
    };
  }, [transactions, year, month]);

  function deltaLabel(current: number, previous: number) {
    if (previous <= 0) return null;
    const pct = Math.round(((current - previous) / previous) * 100);
    if (pct === 0) return "igual ao mês passado";
    return `${pct > 0 ? "+" : ""}${pct}% vs. mês passado`;
  }

  const { year: curYear, month: curMonth } = currentYearMonth();
  const isCurrentMonth = year === curYear && month === curMonth;
  const today = new Date().getDate();

  // Categoria "estourando o padrão" = gastou bem mais que a média dos últimos
  // 3 meses. Só faz sentido como alerta no mês corrente — mês passado já foi.
  const overspendByCategory = useMemo(() => {
    if (!isCurrentMonth) return new Map<string, number>();
    const historicalKeys = [1, 2, 3].map((n) => {
      const { year: y, month: m } = shiftMonth(year, month, -n);
      return toMonthKey(y, m);
    });
    const result = new Map<string, number>();
    for (const { categoryId, amount } of expensesByCategory) {
      if (categoryId === "sem-categoria") continue;
      const historicalTotal = historicalKeys.reduce((sum, key) => {
        const monthTotal = transactions
          .filter((t) => t.kind === "expense" && t.category_id === categoryId && t.occurred_on.startsWith(key))
          .reduce((s, t) => s + t.amount, 0);
        return sum + monthTotal;
      }, 0);
      const avg = historicalTotal / 3;
      if (avg > 0 && amount > avg * 1.3) {
        result.set(categoryId, Math.round(((amount - avg) / avg) * 100));
      }
    }
    return result;
  }, [isCurrentMonth, expensesByCategory, transactions, year, month]);
  const paidBillIdsThisMonth = new Set(
    payments.filter((p) => p.year === curYear && p.month === curMonth).map((p) => p.recurring_bill_id),
  );
  const pendingBills = bills.filter((b) => !paidBillIdsThisMonth.has(b.id));
  const overdueCount = pendingBills.filter((b) => today > b.due_day).length;

  if (loading) return <p className="text-sm text-[var(--color-text-muted)]">Carregando...</p>;

  return (
    <div className="flex flex-col gap-4">
      <QuickCapture />

      <Card
        className="relative overflow-hidden border-none text-white"
        style={{ background: "linear-gradient(135deg, var(--gradient-start), var(--gradient-end))" }}
      >
        <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-6 h-28 w-28 rounded-full bg-black/10 blur-2xl" />
        <p className="relative text-xs font-medium uppercase tracking-wide opacity-75">Saldo total</p>
        <p className="font-display tabular-nums relative mt-1 text-4xl font-bold tracking-tight">
          {formatCurrency(totalBalance)}
        </p>
      </Card>

      <Card className="flex flex-col gap-3">
        <MonthNavigator year={year} month={month} onChange={(y, m) => setViewedMonth({ year: y, month: m })} />
        <div className="flex gap-6 text-xs">
          <div>
            <p className="tabular-nums font-medium" style={{ color: "var(--color-income)" }}>
              ↑ Entradas: {formatCurrency(monthIncome)}
            </p>
            {deltaLabel(monthIncome, previousMonth.income) && (
              <p className="text-[var(--color-text-muted)]">{deltaLabel(monthIncome, previousMonth.income)}</p>
            )}
          </div>
          <div>
            <p className="tabular-nums font-medium" style={{ color: "var(--color-expense)" }}>
              ↓ Saídas: {formatCurrency(monthExpense)}
            </p>
            {deltaLabel(monthExpense, previousMonth.expense) && (
              <p className="text-[var(--color-text-muted)]">{deltaLabel(monthExpense, previousMonth.expense)}</p>
            )}
          </div>
        </div>
      </Card>

      <AiInsightCard year={year} month={month} />

      {bills.length > 0 && (
        <Link to="/lancamentos" className="block active:scale-[0.98]">
          <Card className="flex items-center justify-between py-3">
            <div className="flex items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: overdueCount > 0 ? "color-mix(in srgb, var(--color-expense) 15%, transparent)" : "color-mix(in srgb, var(--color-primary) 15%, transparent)",
                  color: overdueCount > 0 ? "var(--color-expense)" : "var(--color-primary)",
                }}
              >
                {overdueCount > 0 ? <AlertTriangle size={17} /> : <CalendarClock size={17} />}
              </span>
              <div>
                <p className="text-sm font-medium text-[var(--color-text)]">Contas fixas do mês</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {bills.length - pendingBills.length} de {bills.length} pagas
                  {overdueCount > 0 ? ` · ${overdueCount} atrasada${overdueCount > 1 ? "s" : ""}` : ""}
                </p>
              </div>
            </div>
          </Card>
        </Link>
      )}

      <Link to="/caixinhas" className="block active:scale-[0.98]">
        <Card className="flex items-center justify-between py-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              style={{ background: "color-mix(in srgb, var(--color-primary) 15%, transparent)", color: "var(--color-primary)" }}
            >
              <PiggyBank size={17} />
            </span>
            <div>
              <p className="text-sm font-medium text-[var(--color-text)]">Caixinhas</p>
              <p className="text-xs text-[var(--color-text-muted)]">
                {goals.length === 0
                  ? "Separe dinheiro para um objetivo"
                  : `${goals.length} caixinha${goals.length > 1 ? "s" : ""} · ${formatCurrency(
                      [...savedByGoal.values()].reduce((s, v) => s + v, 0),
                    )} guardado`}
              </p>
            </div>
          </div>
        </Card>
      </Link>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Contas</h2>
        <div className="flex flex-col gap-2">
          {accounts.length === 0 && (
            <EmptyState icon={Wallet} title="Nenhuma conta ainda" description='Crie a primeira na aba "Contas".' />
          )}
          {accounts.map((account) => {
            const Icon = ACCOUNT_TYPE_ICONS[account.type];
            return (
              <Card key={account.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                    style={{
                      background: `color-mix(in srgb, ${account.color} 18%, transparent)`,
                      color: account.color,
                    }}
                  >
                    <Icon size={17} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-[var(--color-text)]">{account.name}</p>
                    <p className="text-xs text-[var(--color-text-muted)]">{memberName(account.owner_id)}</p>
                  </div>
                </div>
                <p className="text-sm font-semibold tabular-nums text-[var(--color-text)]">
                  {formatCurrency(balances.get(account.id) ?? 0)}
                </p>
              </Card>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text)]">Gastos por categoria</h2>
          <Link to="/relatorios" className="flex items-center gap-1 text-xs font-medium text-[var(--color-primary)]">
            <BarChart3 size={13} /> Ver relatórios
          </Link>
        </div>
        <CategoryBreakdownCard
          rows={expensesByCategory}
          kind="expense"
          emptyIcon={PiggyBank}
          emptyTitle="Nenhum gasto neste mês"
          emptyDescription="Seus gastos por categoria aparecem aqui."
          overspendByCategory={overspendByCategory}
        />
      </div>

      {incomeByCategory.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Receitas por categoria</h2>
          <CategoryBreakdownCard
            rows={incomeByCategory}
            kind="income"
            emptyIcon={PiggyBank}
            emptyTitle=""
            emptyDescription=""
          />
        </div>
      )}

      <div>
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Lançamentos do mês</h2>
        <div className="flex flex-col gap-2">
          {monthTransactions.length === 0 && (
            <EmptyState icon={Receipt} title="Nenhum lançamento neste mês" description="Use o assistente acima ou a aba Lançamentos." />
          )}
          {monthTransactions.slice(0, 15).map((t) => (
            <Card key={t.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm text-[var(--color-text)]">{t.description || categoryName(t.category_id)?.name || "—"}</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {formatDate(t.occurred_on)} · {memberName(t.member_id)}
                </p>
              </div>
              <p
                className="text-sm font-semibold tabular-nums"
                style={{ color: t.kind === "income" ? "var(--color-income)" : "var(--color-expense)" }}
              >
                {t.kind === "income" ? "+" : "-"}
                {formatCurrency(t.amount)}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
