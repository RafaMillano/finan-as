import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, PiggyBank, Receipt, Wallet } from "lucide-react";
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
import { formatCurrency, formatDate } from "@/lib/format";
import { getCategoryIcon } from "@/lib/category-icon";
import { ACCOUNT_TYPE_ICONS } from "@/lib/account-icon";
import { currentYearMonth, monthKey as toMonthKey, shiftMonth, installmentNumber } from "@/lib/month";
import type { Category, RecurringBill, Transaction, TransactionKind } from "@/types/database";

// Soma o que já foi pago/recebido (lançamentos) com o que ainda está previsto
// (contas fixas do mês que ainda não foram marcadas), por categoria — assim
// uma conta fixa categorizada aparece aqui mesmo antes de ser paga.
function categoryBreakdown(
  kind: TransactionKind,
  monthTransactions: Transaction[],
  unpaidBills: RecurringBill[],
  categoryName: (id: string | null) => Category | undefined,
) {
  const totals = new Map<string, { paid: number; pending: number }>();
  for (const t of monthTransactions) {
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
  const unpaidBillsThisMonth = useMemo(() => {
    return bills
      .filter((bill) => {
        const installment = installmentNumber(bill.start_year, bill.start_month, year, month);
        return installment >= 1 && (!bill.total_installments || installment <= bill.total_installments);
      })
      .filter((bill) => !payments.some((p) => p.recurring_bill_id === bill.id && p.year === year && p.month === month));
  }, [bills, payments, year, month]);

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
  const maxCategoryAmount = expensesByCategory[0]?.amount ?? 0;
  const maxIncomeCategoryAmount = incomeByCategory[0]?.amount ?? 0;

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
        <Link to="/fixas" className="block active:scale-[0.98]">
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
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Gastos por categoria</h2>
        <Card className="flex flex-col gap-3">
          {expensesByCategory.length === 0 && (
            <EmptyState icon={PiggyBank} title="Nenhum gasto neste mês" description="Seus gastos por categoria aparecem aqui." />
          )}
          {expensesByCategory.map(({ categoryId, amount, paid, pending, category }) => {
            const Icon = getCategoryIcon(category?.name);
            const color = category?.color ?? "#64748b";
            const paidPct = maxCategoryAmount ? (paid / maxCategoryAmount) * 100 : 0;
            const pendingPct = maxCategoryAmount ? (pending / maxCategoryAmount) * 100 : 0;
            return (
              <div key={categoryId} className="flex items-center gap-3">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                  style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                >
                  <Icon size={15} />
                </span>
                <div className="flex-1">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-[var(--color-text)]">
                      {category?.name ?? "Sem categoria"}
                      {overspendByCategory.has(categoryId) && (
                        <span className="flex items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--color-expense)_15%,transparent)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-expense)]">
                          <AlertTriangle size={9} /> {overspendByCategory.get(categoryId)}% acima da média
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums text-[var(--color-text-muted)]">{formatCurrency(amount)}</span>
                  </div>
                  <div className="relative h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                    <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${paidPct}%`, background: color }} />
                    <div
                      className="absolute inset-y-0 rounded-full"
                      style={{ left: `${paidPct}%`, width: `${pendingPct}%`, background: color, opacity: 0.35 }}
                    />
                  </div>
                  {pending > 0 && (
                    <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                      {paid > 0 ? `${formatCurrency(paid)} pago · ${formatCurrency(pending)} a pagar` : `${formatCurrency(pending)} a pagar`}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      </div>

      {incomeByCategory.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Receitas por categoria</h2>
          <Card className="flex flex-col gap-3">
            {incomeByCategory.map(({ categoryId, amount, paid, pending, category }) => {
              const Icon = getCategoryIcon(category?.name);
              const color = category?.color ?? "var(--color-income)";
              const paidPct = maxIncomeCategoryAmount ? (paid / maxIncomeCategoryAmount) * 100 : 0;
              const pendingPct = maxIncomeCategoryAmount ? (pending / maxIncomeCategoryAmount) * 100 : 0;
              return (
                <div key={categoryId} className="flex items-center gap-3">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                  >
                    <Icon size={15} />
                  </span>
                  <div className="flex-1">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-[var(--color-text)]">{category?.name ?? "Sem categoria"}</span>
                      <span className="tabular-nums text-[var(--color-text-muted)]">{formatCurrency(amount)}</span>
                    </div>
                    <div className="relative h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${paidPct}%`, background: color }} />
                      <div
                        className="absolute inset-y-0 rounded-full"
                        style={{ left: `${paidPct}%`, width: `${pendingPct}%`, background: color, opacity: 0.35 }}
                      />
                    </div>
                    {pending > 0 && (
                      <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                        {paid > 0
                          ? `${formatCurrency(paid)} recebido · ${formatCurrency(pending)} a receber`
                          : `${formatCurrency(pending)} a receber`}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </Card>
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
