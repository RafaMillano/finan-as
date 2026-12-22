import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Check, Pencil, Plus, Search, Tag, Trash2, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { useRecurringBills } from "@/contexts/RecurringBillsContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/Field";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { DateField } from "@/components/ui/DateField";
import { DueDayField } from "@/components/ui/DueDayField";
import { CategorySelect } from "@/components/ui/CategorySelect";
import { MonthNavigator } from "@/components/MonthNavigator";
import { EmptyState } from "@/components/EmptyState";
import { getCategoryIcon } from "@/lib/category-icon";
import { formatCurrency, formatCurrencyInput, formatDate, parseCurrencyInput, todayIso } from "@/lib/format";
import { currentYearMonth, monthKey as toMonthKey, MONTH_NAMES, shiftMonth } from "@/lib/month";
import { billOccurrenceNumber, isBillPaidInMonth, unpaidBillsForMonth } from "@/lib/recurring-bills";
import type { BillPayment, RecurringBill, Transaction, TransactionKind } from "@/types/database";

const INTERVAL_OPTIONS = [
  { value: 1, label: "Mensal" },
  { value: 2, label: "A cada 2 meses" },
  { value: 3, label: "Trimestral" },
  { value: 6, label: "Semestral" },
  { value: 12, label: "Anual" },
];

type Recurrence = "unica" | "recorrente" | "parcelada";
type EditingItem = { kind: "transaction"; data: Transaction } | { kind: "bill"; data: RecurringBill } | null;

// Lista mês a mês de uma conta parcelada/única, pra mostrar quais ocorrências
// já foram pagas e deixar pular direto pro mês de qualquer uma delas.
function installmentSchedule(bill: RecurringBill, payments: BillPayment[]) {
  const total = bill.total_installments ?? 1;
  const interval = bill.interval_months || 1;
  const { year: curYear, month: curMonth } = currentYearMonth();
  const todayKey = toMonthKey(curYear, curMonth);
  const items: { num: number; year: number; month: number; paid: boolean; isPast: boolean }[] = [];
  for (let n = 1; n <= total; n++) {
    const { year, month } = shiftMonth(bill.start_year, bill.start_month, (n - 1) * interval);
    const key = toMonthKey(year, month);
    items.push({ num: n, year, month, paid: isBillPaidInMonth(bill, payments, year, month), isPast: key < todayKey });
  }
  return items;
}

export function Lancamentos() {
  const { member, members } = useFamily();
  const { accounts, categories, transactions, createTransaction, updateTransaction, deleteTransaction } = useFinanceData();
  const { loading, bills, payments, createBill, updateBill, deactivateBill, markPaid, undoPayment } = useRecurringBills();
  const [{ year, month }, setViewedMonth] = useState(currentYearMonth());

  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<EditingItem>(null);
  const [isFixed, setIsFixed] = useState(false);
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [dueDay, setDueDay] = useState(todayIso().slice(-2));
  const [recurrence, setRecurrence] = useState<Recurrence>("recorrente");
  const [intervalMonths, setIntervalMonths] = useState(1);
  const [installmentsCount, setInstallmentsCount] = useState("");
  const [startMonthInput, setStartMonthInput] = useState("");
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const memberName = useMemo(() => {
    const map = new Map(members.map((m) => [m.id, m.display_name]));
    return (id: string) => map.get(id) ?? "—";
  }, [members]);

  const categoryOf = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c]));
    return (id: string | null) => (id ? map.get(id) : undefined);
  }, [categories]);

  const myAccounts = accounts.filter((a) => a.owner_id === member?.id);

  const { year: curYear, month: curMonth } = currentYearMonth();
  const isCurrentMonth = year === curYear && month === curMonth;
  const today = new Date().getDate();

  const monthKeyStr = toMonthKey(year, month);

  // Transação gerada ao marcar uma conta fixa como paga não entra na lista
  // como um lançamento à parte (a própria conta já mostra "Pago: R$X") nem é
  // somada nos totais do mês de novo — ela já conta pelo pagamento da conta
  // (que usa o mês da conta, não a data real da transação).
  const paidTransactionIds = useMemo(() => new Set(payments.map((p) => p.transaction_id)), [payments]);
  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.occurred_on.startsWith(monthKeyStr) && !paidTransactionIds.has(t.id)),
    [transactions, monthKeyStr, paidTransactionIds],
  );

  const monthBills = useMemo(() => {
    return bills
      .map((bill) => ({ bill, occurrence: billOccurrenceNumber(bill, year, month) }))
      .filter((x): x is { bill: RecurringBill; occurrence: number } => x.occurrence !== null);
  }, [bills, year, month]);

  const paymentFor = useMemo(() => {
    const map = new Map(payments.map((p) => [`${p.recurring_bill_id}-${p.year}-${p.month}`, p]));
    return (billId: string) => map.get(`${billId}-${year}-${month}`);
  }, [payments, year, month]);

  const unpaidBills = useMemo(() => unpaidBillsForMonth(bills, payments, year, month), [bills, payments, year, month]);
  const billsRealized = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const { bill } of monthBills) {
      const payment = paymentFor(bill.id);
      if (!payment) continue;
      if (bill.kind === "income") income += payment.amount;
      else expense += payment.amount;
    }
    return { income, expense };
  }, [monthBills, paymentFor]);
  const realizedIncome = billsRealized.income + monthTransactions.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
  const realizedExpense = billsRealized.expense + monthTransactions.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0);
  const pendingIncome = unpaidBills.filter((b) => b.kind === "income").reduce((s, b) => s + b.estimated_amount, 0);
  const pendingExpense = unpaidBills.filter((b) => b.kind === "expense").reduce((s, b) => s + b.estimated_amount, 0);
  const saldoPrevisto = realizedIncome + pendingIncome - (realizedExpense + pendingExpense);
  const hasAnyIncome = realizedIncome > 0 || pendingIncome > 0;
  const hasAnyExpense = realizedExpense > 0 || pendingExpense > 0;

  type ListEntry =
    | { kind: "transaction"; day: number; data: Transaction }
    | { kind: "bill"; day: number; data: RecurringBill; occurrence: number };

  const combined: ListEntry[] = useMemo(() => {
    const items: ListEntry[] = [
      ...monthTransactions.map((t) => ({ kind: "transaction" as const, day: Number(t.occurred_on.slice(8, 10)), data: t })),
      ...monthBills.map(({ bill, occurrence }) => ({ kind: "bill" as const, day: bill.due_day, data: bill, occurrence })),
    ];
    return items.sort((a, b) => a.day - b.day);
  }, [monthTransactions, monthBills]);

  const visibleEntries = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return combined;
    return combined.filter((entry) => {
      const data = entry.data;
      const label = entry.kind === "transaction" ? (data as Transaction).description : (data as RecurringBill).name;
      const category = categoryOf(data.category_id);
      const account = accounts.find((a) => a.id === data.account_id);
      return [label, category?.name, account?.name].filter(Boolean).some((text) => text!.toLowerCase().includes(term));
    });
  }, [combined, search, categoryOf, accounts]);

  function resetForm() {
    setEditingItem(null);
    setIsFixed(false);
    setKind("expense");
    setAccountId("");
    setCategoryId("");
    setAmount("");
    setName("");
    setOccurredOn(todayIso());
    setDueDay(todayIso().slice(-2));
    setRecurrence("recorrente");
    setIntervalMonths(1);
    setInstallmentsCount("");
    setStartMonthInput(toMonthKey(year, month));
    setAlreadyPaid(false);
    setError(null);
  }

  function openNew() {
    if (showForm && !editingItem) {
      setShowForm(false);
      return;
    }
    resetForm();
    setShowForm(true);
  }

  function openEditTransaction(t: Transaction) {
    setEditingItem({ kind: "transaction", data: t });
    setIsFixed(false);
    setKind(t.kind);
    setAccountId(t.account_id ?? "");
    setCategoryId(t.category_id ?? "");
    setAmount(formatCurrencyInput(t.amount));
    setName(t.description ?? "");
    setOccurredOn(t.occurred_on);
    setError(null);
    setShowForm(true);
  }

  function openEditBill(bill: RecurringBill) {
    setEditingItem({ kind: "bill", data: bill });
    setIsFixed(true);
    setKind(bill.kind);
    setAccountId(bill.account_id ?? "");
    setCategoryId(bill.category_id ?? "");
    setAmount(formatCurrencyInput(bill.estimated_amount));
    setName(bill.name);
    setDueDay(String(bill.due_day));
    if (bill.total_installments === 1) {
      setRecurrence("unica");
      setInstallmentsCount("");
    } else if (bill.total_installments && bill.total_installments > 1) {
      setRecurrence("parcelada");
      setInstallmentsCount(String(bill.total_installments));
    } else {
      setRecurrence("recorrente");
      setInstallmentsCount("");
    }
    setIntervalMonths(bill.interval_months || 1);
    setStartMonthInput(toMonthKey(bill.start_year, bill.start_month));
    setAlreadyPaid(false);
    setError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!member) return;
    setError(null);

    const numericAmount = parseCurrencyInput(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError("Preencha um valor válido.");
      return;
    }

    if (!isFixed) {
      setSubmitting(true);
      const payload = {
        account_id: accountId || null,
        category_id: categoryId || null,
        kind,
        amount: numericAmount,
        description: name || null,
        occurred_on: occurredOn,
      };
      const result =
        editingItem?.kind === "transaction"
          ? await updateTransaction(editingItem.data.id, payload)
          : await createTransaction({ ...payload, member_id: member.id });
      setSubmitting(false);
      if (result.error) {
        setError(result.error);
        return;
      }
    } else {
      if (!name.trim()) {
        setError("Dê um nome pra essa conta fixa.");
        return;
      }
      let totalInstallments: number | null = null;
      let effectiveInterval = 1;
      if (recurrence === "unica") totalInstallments = 1;
      if (recurrence === "parcelada") {
        const n = Number(installmentsCount);
        if (!n || n < 2) {
          setError("Informe o número de parcelas (2 ou mais).");
          return;
        }
        totalInstallments = n;
      }
      if (recurrence === "recorrente") effectiveInterval = intervalMonths;

      const [startYearStr, startMonthStr] = startMonthInput.split("-");
      const startYear = Number(startYearStr);
      const startMonth = Number(startMonthStr);
      if (!startYear || !startMonth) {
        setError("Escolha o mês de início.");
        return;
      }

      const payload = {
        name,
        kind,
        account_id: accountId || null,
        category_id: categoryId || null,
        estimated_amount: numericAmount,
        due_day: Number(dueDay) || 1,
        total_installments: totalInstallments,
        interval_months: effectiveInterval,
        start_year: startYear,
        start_month: startMonth,
      };

      setSubmitting(true);
      if (editingItem?.kind === "bill") {
        const result = await updateBill(editingItem.data.id, payload);
        setSubmitting(false);
        if (result.error) {
          setError(result.error);
          return;
        }
      } else {
        const result = await createBill(payload);
        setSubmitting(false);
        if (result.error) {
          setError(result.error);
          return;
        }
        if (alreadyPaid && result.bill) {
          await markPaid(result.bill, {
            year: startYear,
            month: startMonth,
            amount: numericAmount,
            account_id: payload.account_id,
            paid_on: todayIso(),
          });
        }
      }
    }

    resetForm();
    setShowForm(false);
  }

  if (loading) return <p className="text-sm text-[var(--color-text-muted)]">Carregando...</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Lançamentos</h1>
        <div className="flex items-center gap-2">
          <Link
            to="/categorias"
            className="flex items-center gap-1 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <Tag size={14} /> Categorias
          </Link>
          <Button variant="secondary" onClick={openNew}>
            <Plus size={16} /> Novo
          </Button>
        </div>
      </div>

      {showForm && (
        <Card>
          <form key={editingItem ? `${editingItem.kind}-${editingItem.data.id}` : "new"} onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="flex rounded-xl border border-[var(--color-border)] p-1 text-sm">
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium ${kind === "expense" ? "bg-[var(--color-expense)] text-white" : "text-[var(--color-text-muted)]"}`}
                onClick={() => {
                  setKind("expense");
                  setCategoryId("");
                }}
              >
                Saída
              </button>
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium ${kind === "income" ? "bg-[var(--color-income)] text-white" : "text-[var(--color-text-muted)]"}`}
                onClick={() => {
                  setKind("income");
                  setCategoryId("");
                }}
              >
                Entrada
              </button>
            </div>

            {!editingItem && (
              <div>
                <Label>É uma conta fixa?</Label>
                <div className="flex rounded-xl border border-[var(--color-border)] p-1 text-sm">
                  <button
                    type="button"
                    className={`flex-1 rounded-lg py-1.5 font-medium transition ${!isFixed ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
                    onClick={() => setIsFixed(false)}
                  >
                    Não
                  </button>
                  <button
                    type="button"
                    className={`flex-1 rounded-lg py-1.5 font-medium transition ${isFixed ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
                    onClick={() => setIsFixed(true)}
                  >
                    Sim
                  </button>
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="itemName">{isFixed ? "Nome" : "Descrição (opcional)"}</Label>
              <Input
                id="itemName"
                required={isFixed}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isFixed ? (kind === "income" ? "Ex: Aluguel recebido" : "Ex: Aluguel") : undefined}
              />
            </div>

            <div>
              <Label htmlFor="itemAmount">{isFixed ? "Valor estimado" : "Valor"}</Label>
              <CurrencyInput id="itemAmount" required placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>

            <CategorySelect id="itemCategory" kind={kind} value={categoryId} onChange={setCategoryId} />

            <div>
              <Label htmlFor="itemAccount">{kind === "income" ? "Cai em (opcional)" : "Paga com (opcional)"}</Label>
              <Select id="itemAccount" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Sem conta</option>
                {myAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>

            {!isFixed ? (
              <div>
                <Label htmlFor="itemDate">Data</Label>
                <DateField id="itemDate" value={occurredOn} onChange={setOccurredOn} />
              </div>
            ) : (
              <>
                <div>
                  <Label htmlFor="itemDueDay">Dia do vencimento</Label>
                  <DueDayField id="itemDueDay" value={Number(dueDay) || 1} onChange={(d) => setDueDay(String(d))} />
                </div>

                <div>
                  <Label>Repete</Label>
                  <div className="flex rounded-xl border border-[var(--color-border)] p-1 text-xs">
                    {(
                      [
                        { value: "unica", label: "Única vez" },
                        { value: "recorrente", label: "Recorrente" },
                        { value: "parcelada", label: "Parcelado" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`flex-1 rounded-lg py-1.5 font-medium transition ${recurrence === opt.value ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
                        onClick={() => setRecurrence(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {recurrence === "recorrente" && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {INTERVAL_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            intervalMonths === opt.value
                              ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                              : "border-[var(--color-border)] text-[var(--color-text-muted)]"
                          }`}
                          onClick={() => setIntervalMonths(opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {recurrence === "parcelada" && (
                    <Input
                      type="number"
                      min={2}
                      className="mt-2"
                      placeholder="Em quantas vezes? Ex: 10"
                      value={installmentsCount}
                      onChange={(e) => setInstallmentsCount(e.target.value)}
                    />
                  )}
                </div>

                <div>
                  <Label htmlFor="start_month">Começa em</Label>
                  <Input
                    id="start_month"
                    type="month"
                    required
                    value={startMonthInput}
                    onChange={(e) => setStartMonthInput(e.target.value)}
                  />
                  <div className="mt-1.5 flex items-center justify-between">
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {startMonthInput && /^\d{4}-\d{2}$/.test(startMonthInput)
                        ? `1ª vez em ${MONTH_NAMES[Number(startMonthInput.slice(5, 7)) - 1]}/${startMonthInput.slice(0, 4)}`
                        : "Escolha o mês da primeira cobrança"}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="text-[11px] font-medium text-[var(--color-primary)]"
                        onClick={() => setStartMonthInput(toMonthKey(year, month))}
                      >
                        Este mês
                      </button>
                      <button
                        type="button"
                        className="text-[11px] font-medium text-[var(--color-primary)]"
                        onClick={() => {
                          const next = shiftMonth(year, month, 1);
                          setStartMonthInput(toMonthKey(next.year, next.month));
                        }}
                      >
                        Mês que vem
                      </button>
                    </div>
                  </div>
                </div>

                {!editingItem && (
                  <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                    <input
                      type="checkbox"
                      checked={alreadyPaid}
                      onChange={(e) => setAlreadyPaid(e.target.checked)}
                      className="h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                    />
                    {kind === "income" ? "Já foi recebida" : "Já foi paga"}
                  </label>
                )}
              </>
            )}

            {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}

            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={submitting}>
                {editingItem ? "Salvar alterações" : "Salvar"}
              </Button>
              {editingItem && (
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    resetForm();
                    setShowForm(false);
                  }}
                >
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      <Card>
        <MonthNavigator year={year} month={month} onChange={(y, m) => setViewedMonth({ year: y, month: m })} />
      </Card>

      {(hasAnyIncome || hasAnyExpense) && (
        <Card
          className="relative overflow-hidden border-none text-white"
          style={{
            background:
              saldoPrevisto >= 0
                ? "linear-gradient(135deg, var(--gradient-start), var(--gradient-end))"
                : "linear-gradient(135deg, #b91c1c, #7f1d1d)",
          }}
        >
          <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wide opacity-75">Saldo previsto do mês</p>
              <p className="font-display tabular-nums text-2xl font-bold">{formatCurrency(saldoPrevisto)}</p>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {hasAnyIncome && (
                <>
                  <div>
                    <p className="uppercase tracking-wide opacity-75">Recebido</p>
                    <p className="tabular-nums font-semibold">{formatCurrency(realizedIncome)}</p>
                  </div>
                  <div>
                    <p className="uppercase tracking-wide opacity-75">A receber</p>
                    <p className="tabular-nums font-semibold">{formatCurrency(pendingIncome)}</p>
                  </div>
                </>
              )}
              {hasAnyExpense && (
                <>
                  <div>
                    <p className="uppercase tracking-wide opacity-75">Pago</p>
                    <p className="tabular-nums font-semibold">{formatCurrency(realizedExpense)}</p>
                  </div>
                  <div>
                    <p className="uppercase tracking-wide opacity-75">A pagar</p>
                    <p className="tabular-nums font-semibold">{formatCurrency(pendingExpense)}</p>
                  </div>
                </>
              )}
            </div>
          </div>
        </Card>
      )}

      {combined.length > 0 && (
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por descrição, categoria ou conta..."
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pl-9 pr-3 text-sm text-[var(--color-text)] outline-none placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)]"
          />
        </div>
      )}

      <div className="flex flex-col gap-2">
        {combined.length === 0 && (
          <EmptyState
            icon={Plus}
            title="Nada neste mês ainda"
            description='Adicione um lançamento com o botão "Novo" acima — contas fixas ou avulsos, tudo aqui.'
          />
        )}
        {combined.length > 0 && visibleEntries.length === 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">Nenhum lançamento encontrado para "{search}".</p>
        )}

        {visibleEntries.map((entry) => {
          const category = categoryOf(entry.data.category_id);
          const Icon = getCategoryIcon(category?.name);
          const iconBadge = (
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              style={{
                background: `color-mix(in srgb, ${category?.color ?? "#64748b"} 18%, transparent)`,
                color: category?.color ?? "#64748b",
              }}
            >
              <Icon size={16} />
            </span>
          );

          if (entry.kind === "transaction") {
            const t = entry.data;
            const account = accounts.find((a) => a.id === t.account_id);
            const isMine = t.member_id === member?.id;
            return (
              <Card
                key={`tx-${t.id}`}
                className={`flex items-center gap-3 py-3 ${isMine ? "cursor-pointer active:scale-[0.99]" : ""}`}
                onClick={() => isMine && openEditTransaction(t)}
              >
                {iconBadge}
                <div className="flex-1">
                  <p className="text-sm text-[var(--color-text)]">{t.description || category?.name || "—"}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {formatDate(t.occurred_on)} · {account?.name ?? "Sem conta"} · {memberName(t.member_id)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p
                    className="text-sm font-semibold tabular-nums"
                    style={{ color: t.kind === "income" ? "var(--color-income)" : "var(--color-expense)" }}
                  >
                    {t.kind === "income" ? "+" : "-"}
                    {formatCurrency(t.amount)}
                  </p>
                  {isMine && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditTransaction(t);
                        }}
                        className="text-[var(--color-text-muted)] hover:text-[var(--color-primary)]"
                        aria-label="Editar lançamento"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteTransaction(t.id);
                        }}
                        className="text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
                        aria-label="Excluir lançamento"
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              </Card>
            );
          }

          const bill = entry.data;
          const occurrence = entry.occurrence;
          const payment = paymentFor(bill.id);
          const overdue = !payment && isCurrentMonth && today > bill.due_day;
          const isPaying = payingBillId === bill.id;
          const isIncome = bill.kind === "income";

          return (
            <Card key={`bill-${bill.id}`} className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                {iconBadge}
                <div className="flex-1">
                  <p className="text-sm font-medium text-[var(--color-text)]">{bill.name}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Vence dia {bill.due_day} · {formatCurrency(bill.estimated_amount)}
                    {bill.total_installments && bill.total_installments > 1 ? (
                      <>
                        {" · "}
                        <button
                          type="button"
                          className="underline decoration-dotted hover:text-[var(--color-primary)]"
                          onClick={() => setExpandedScheduleId((cur) => (cur === bill.id ? null : bill.id))}
                        >
                          Parcela {occurrence}/{bill.total_installments}
                        </button>
                      </>
                    ) : bill.interval_months > 1 ? (
                      ` · ${INTERVAL_OPTIONS.find((o) => o.value === bill.interval_months)?.label ?? `A cada ${bill.interval_months} meses`}`
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {bill.created_by === member?.id && (
                    <button
                      onClick={() => openEditBill(bill)}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-primary)]"
                      aria-label="Editar conta fixa"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  <StatusBadge paid={!!payment} overdue={overdue} isIncome={isIncome} />
                </div>
              </div>

              {expandedScheduleId === bill.id && bill.total_installments && bill.total_installments > 1 && (
                <div className="flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-3">
                  {installmentSchedule(bill, payments).map((item) => {
                    const isViewed = item.year === year && item.month === month;
                    const missed = !item.paid && item.isPast;
                    return (
                      <button
                        key={item.num}
                        type="button"
                        onClick={() => setViewedMonth({ year: item.year, month: item.month })}
                        title={`${MONTH_NAMES[item.month - 1]}/${item.year}`}
                        className="flex h-7 w-10 flex-col items-center justify-center rounded-lg border text-[10px] font-medium transition"
                        style={{
                          borderColor: isViewed ? "var(--color-primary)" : "var(--color-border)",
                          background: item.paid
                            ? "color-mix(in srgb, var(--color-income) 18%, transparent)"
                            : missed
                              ? "color-mix(in srgb, var(--color-expense) 15%, transparent)"
                              : "transparent",
                          color: item.paid
                            ? "var(--color-income)"
                            : missed
                              ? "var(--color-expense)"
                              : "var(--color-text-muted)",
                        }}
                      >
                        <span>{item.num}</span>
                        <span className="text-[8px] opacity-80">{MONTH_NAMES[item.month - 1].slice(0, 3)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {payment ? (
                <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                  <span className="tabular-nums" style={{ color: isIncome ? "var(--color-income)" : "var(--color-expense)" }}>
                    {isIncome ? "Recebido" : "Pago"}: {formatCurrency(payment.amount)}
                  </span>
                  <button
                    onClick={() => undoPayment(payment)}
                    className="flex items-center gap-1 text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
                  >
                    <Undo2 size={14} /> Desfazer
                  </button>
                </div>
              ) : isPaying ? (
                <PayForm
                  bill={bill}
                  onCancel={() => setPayingBillId(null)}
                  onConfirm={async (amt, paidOn) => {
                    await markPaid(bill, { year, month, amount: amt, account_id: bill.account_id, paid_on: paidOn });
                    setPayingBillId(null);
                  }}
                />
              ) : (
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => setPayingBillId(bill.id)}>
                    <Check size={16} /> {isIncome ? "Marcar como recebido" : "Marcar como pago"}
                  </Button>
                  {bill.created_by === member?.id && (
                    <button
                      onClick={() => deactivateBill(bill.id)}
                      className="px-2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
                    >
                      Remover
                    </button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function StatusBadge({ paid, overdue, isIncome }: { paid: boolean; overdue: boolean; isIncome: boolean }) {
  if (paid) {
    return (
      <span className="rounded-full bg-[color-mix(in_srgb,var(--color-income)_15%,transparent)] px-2 py-0.5 text-xs font-medium text-[var(--color-income)]">
        {isIncome ? "Recebido" : "Pago"}
      </span>
    );
  }
  if (overdue) {
    return (
      <span className="flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--color-expense)_15%,transparent)] px-2 py-0.5 text-xs font-medium text-[var(--color-expense)]">
        <AlertTriangle size={12} /> Atrasado
      </span>
    );
  }
  return (
    <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium text-[var(--color-text-muted)] dark:bg-white/10">
      Pendente
    </span>
  );
}

function PayForm({
  bill,
  onCancel,
  onConfirm,
}: {
  bill: RecurringBill;
  onCancel: () => void;
  onConfirm: (amount: number, paidOn: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(formatCurrencyInput(bill.estimated_amount));
  const [paidOn, setPaidOn] = useState(todayIso());
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-3">
      <CurrencyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
      <DateField value={paidOn} onChange={setPaidOn} />
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={submitting}
          onClick={async () => {
            setSubmitting(true);
            await onConfirm(parseCurrencyInput(amount), paidOn);
            setSubmitting(false);
          }}
        >
          Confirmar
        </Button>
        <Button variant="secondary" className="flex-1" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
