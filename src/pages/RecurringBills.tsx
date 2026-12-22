import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CalendarClock, Check, Pencil, Plus, Undo2 } from "lucide-react";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { useRecurringBills } from "@/contexts/RecurringBillsContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/Field";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { MonthNavigator } from "@/components/MonthNavigator";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency, formatCurrencyInput, parseCurrencyInput, todayIso } from "@/lib/format";
import { currentYearMonth, installmentNumber, monthKey, MONTH_NAMES, shiftMonth } from "@/lib/month";
import type { BillPayment, RecurringBill, TransactionKind } from "@/types/database";

// Lista mês a mês de uma conta parcelada/única, pra mostrar quais parcelas já
// foram pagas e deixar pular direto pro mês de qualquer uma delas.
function installmentSchedule(bill: RecurringBill, payments: BillPayment[]) {
  const total = bill.total_installments ?? 1;
  const paidSet = new Set(payments.filter((p) => p.recurring_bill_id === bill.id).map((p) => monthKey(p.year, p.month)));
  const { year: curYear, month: curMonth } = currentYearMonth();
  const todayKey = monthKey(curYear, curMonth);
  const items: { num: number; year: number; month: number; paid: boolean; isPast: boolean }[] = [];
  for (let n = 1; n <= total; n++) {
    const { year, month } = shiftMonth(bill.start_year, bill.start_month, n - 1);
    const key = monthKey(year, month);
    items.push({ num: n, year, month, paid: paidSet.has(key), isPast: key < todayKey });
  }
  return items;
}

export function RecurringBills() {
  const { member } = useFamily();
  const { accounts, categories } = useFinanceData();
  const { loading, bills, payments, createBill, updateBill, deactivateBill, markPaid, undoPayment } = useRecurringBills();
  const [{ year, month }, setViewedMonth] = useState(currentYearMonth());
  const [showForm, setShowForm] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);
  const [formKind, setFormKind] = useState<TransactionKind>("expense");
  const [recurrence, setRecurrence] = useState<"mensal" | "parcelada" | "unica">("mensal");
  const [installmentsCount, setInstallmentsCount] = useState("");
  const [startMonthInput, setStartMonthInput] = useState("");
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);

  const myAccounts = accounts.filter((a) => a.owner_id === member?.id);
  const categoriesForKind = categories.filter((c) => c.kind === formKind);

  const paymentFor = useMemo(() => {
    const map = new Map(payments.map((p) => [`${p.recurring_bill_id}-${p.year}-${p.month}`, p]));
    return (billId: string) => map.get(`${billId}-${year}-${month}`);
  }, [payments, year, month]);

  const { year: curYear, month: curMonth } = currentYearMonth();
  const isCurrentMonth = year === curYear && month === curMonth;
  const today = new Date().getDate();

  const visibleBills = useMemo(
    () =>
      bills
        .map((bill) => ({ bill, installment: installmentNumber(bill.start_year, bill.start_month, year, month) }))
        .filter(({ bill, installment }) => installment >= 1 && (!bill.total_installments || installment <= bill.total_installments)),
    [bills, year, month],
  );

  const summary = useMemo(() => {
    let incomeReceived = 0;
    let incomeExpected = 0;
    let expensePaid = 0;
    let expenseExpected = 0;

    for (const { bill } of visibleBills) {
      const payment = paymentFor(bill.id);
      const amount = payment ? payment.amount : bill.estimated_amount;
      if (bill.kind === "income") {
        if (payment) incomeReceived += amount;
        else incomeExpected += amount;
      } else {
        if (payment) expensePaid += amount;
        else expenseExpected += amount;
      }
    }

    return { incomeReceived, incomeExpected, expensePaid, expenseExpected };
  }, [visibleBills, paymentFor]);

  const hasIncomeBills = visibleBills.some(({ bill }) => bill.kind === "income");
  const hasExpenseBills = visibleBills.some(({ bill }) => bill.kind === "expense");

  function openNew() {
    if (showForm && !editingBill) {
      setShowForm(false);
      return;
    }
    setEditingBill(null);
    setFormKind("expense");
    setRecurrence("mensal");
    setInstallmentsCount("");
    setStartMonthInput(monthKey(year, month));
    setAlreadyPaid(false);
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(bill: RecurringBill) {
    setEditingBill(bill);
    setFormKind(bill.kind);
    if (bill.total_installments === 1) {
      setRecurrence("unica");
      setInstallmentsCount("");
    } else if (bill.total_installments && bill.total_installments > 1) {
      setRecurrence("parcelada");
      setInstallmentsCount(String(bill.total_installments));
    } else {
      setRecurrence("mensal");
      setInstallmentsCount("");
    }
    setStartMonthInput(monthKey(bill.start_year, bill.start_month));
    setAlreadyPaid(false);
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget; // guarda a referência antes do await — depois dele, e.currentTarget já não existe mais
    setFormError(null);

    let totalInstallments: number | null = null;
    if (recurrence === "unica") totalInstallments = 1;
    if (recurrence === "parcelada") {
      const n = Number(installmentsCount);
      if (!n || n < 2) {
        setFormError("Informe o número de parcelas (2 ou mais).");
        return;
      }
      totalInstallments = n;
    }

    const [startYearStr, startMonthStr] = startMonthInput.split("-");
    const startYear = Number(startYearStr);
    const startMonth = Number(startMonthStr);
    if (!startYear || !startMonth) {
      setFormError("Escolha o mês de início.");
      return;
    }

    const form = new FormData(formEl);
    const payload = {
      name: String(form.get("name")),
      kind: formKind,
      account_id: (form.get("account_id") as string) || null,
      category_id: (form.get("category_id") as string) || null,
      estimated_amount: parseCurrencyInput(String(form.get("estimated_amount"))),
      due_day: Number(form.get("due_day")) || 1,
      total_installments: totalInstallments,
      start_year: startYear,
      start_month: startMonth,
    };

    if (editingBill) {
      const result = await updateBill(editingBill.id, payload);
      if (result.error) {
        setFormError(result.error);
        return;
      }
    } else {
      const result = await createBill(payload);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      if (alreadyPaid && result.bill) {
        await markPaid(result.bill, {
          year: startYear,
          month: startMonth,
          amount: payload.estimated_amount,
          account_id: payload.account_id,
          paid_on: todayIso(),
        });
      }
    }

    formEl.reset();
    setShowForm(false);
    setEditingBill(null);
    setFormKind("expense");
    setRecurrence("mensal");
    setInstallmentsCount("");
    setAlreadyPaid(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Contas fixas</h1>
        <Button variant="secondary" onClick={openNew}>
          <Plus size={16} /> Nova
        </Button>
      </div>

      {showForm && (
        <Card>
          <form key={editingBill?.id ?? "new"} onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="flex rounded-xl border border-[var(--color-border)] p-1 text-sm">
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium transition ${formKind === "expense" ? "bg-[var(--color-expense)] text-white" : "text-[var(--color-text-muted)]"}`}
                onClick={() => setFormKind("expense")}
              >
                Despesa (pago)
              </button>
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium transition ${formKind === "income" ? "bg-[var(--color-income)] text-white" : "text-[var(--color-text-muted)]"}`}
                onClick={() => setFormKind("income")}
              >
                Receita (recebido)
              </button>
            </div>
            <div>
              <Label htmlFor="name">Nome</Label>
              <Input
                id="name"
                name="name"
                required
                defaultValue={editingBill?.name}
                placeholder={formKind === "income" ? "Ex: Aluguel recebido" : "Ex: Aluguel ou Padaria"}
              />
            </div>
            <div>
              <Label htmlFor="estimated_amount">Valor estimado</Label>
              <CurrencyInput
                id="estimated_amount"
                name="estimated_amount"
                required
                defaultValue={editingBill ? formatCurrencyInput(editingBill.estimated_amount) : undefined}
                placeholder="0,00"
              />
            </div>
            <div>
              <Label htmlFor="due_day">Dia do vencimento</Label>
              <Input
                id="due_day"
                name="due_day"
                type="number"
                min={1}
                max={31}
                required
                defaultValue={editingBill?.due_day ?? todayIso().slice(-2)}
              />
            </div>

            <div>
              <Label>Repete</Label>
              <div className="flex rounded-xl border border-[var(--color-border)] p-1 text-xs">
                {(
                  [
                    { value: "mensal", label: "Todo mês" },
                    { value: "parcelada", label: "Parcelado" },
                    { value: "unica", label: "Única vez" },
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
                    onClick={() => setStartMonthInput(monthKey(year, month))}
                  >
                    Este mês
                  </button>
                  <button
                    type="button"
                    className="text-[11px] font-medium text-[var(--color-primary)]"
                    onClick={() => {
                      const next = shiftMonth(year, month, 1);
                      setStartMonthInput(monthKey(next.year, next.month));
                    }}
                  >
                    Mês que vem
                  </button>
                </div>
              </div>
            </div>

            <div>
              <Label htmlFor="account_id">{formKind === "income" ? "Cai em (opcional)" : "Paga com (opcional)"}</Label>
              <Select id="account_id" name="account_id" defaultValue={editingBill?.account_id ?? ""}>
                <option value="">Sem conta</option>
                {myAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="category_id">Categoria</Label>
              <Select id="category_id" name="category_id" defaultValue={editingBill?.category_id ?? ""}>
                <option value="">Sem categoria</option>
                {categoriesForKind.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            {!editingBill && (
              <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={alreadyPaid}
                  onChange={(e) => setAlreadyPaid(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                />
                {formKind === "income" ? "Já foi recebida" : "Já foi paga"}
              </label>
            )}

            {formError && <p className="text-sm text-[var(--color-expense)]">{formError}</p>}

            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                {editingBill ? "Salvar alterações" : "Salvar"}
              </Button>
              {editingBill && (
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    setEditingBill(null);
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

      {(hasIncomeBills || hasExpenseBills) && (
        <Card
          className="relative overflow-hidden border-none text-white"
          style={{ background: "linear-gradient(135deg, var(--gradient-start), var(--gradient-end))" }}
        >
          <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
          <div className="relative grid grid-cols-2 gap-x-4 gap-y-3">
            {hasIncomeBills && (
              <>
                <div>
                  <p className="text-[11px] uppercase tracking-wide opacity-75">Recebido</p>
                  <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(summary.incomeReceived)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide opacity-75">A receber</p>
                  <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(summary.incomeExpected)}</p>
                </div>
              </>
            )}
            {hasExpenseBills && (
              <>
                <div>
                  <p className="text-[11px] uppercase tracking-wide opacity-75">Pago</p>
                  <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(summary.expensePaid)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide opacity-75">A pagar</p>
                  <p className="font-display tabular-nums text-lg font-bold">{formatCurrency(summary.expenseExpected)}</p>
                </div>
              </>
            )}
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {!loading && bills.length === 0 && (
          <EmptyState
            icon={CalendarClock}
            title="Nenhuma conta fixa ainda"
            description="Cadastre aluguel, energia, água... e acompanhe o que falta pagar (ou receber) todo mês."
          />
        )}
        {!loading && bills.length > 0 && visibleBills.length === 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">Nenhuma conta fixa neste mês.</p>
        )}
        {visibleBills.map(({ bill, installment }) => {
          const payment = paymentFor(bill.id);
          const overdue = !payment && isCurrentMonth && today > bill.due_day;
          const isPaying = payingBillId === bill.id;
          const isIncome = bill.kind === "income";

          return (
            <Card key={bill.id} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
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
                          Parcela {installment}/{bill.total_installments}
                        </button>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {bill.created_by === member?.id && (
                    <button
                      onClick={() => openEdit(bill)}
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
                  <span
                    className="tabular-nums"
                    style={{ color: isIncome ? "var(--color-income)" : "var(--color-expense)" }}
                  >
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
                  year={year}
                  month={month}
                  onCancel={() => setPayingBillId(null)}
                  onConfirm={async (amount, paidOn) => {
                    await markPaid(bill, { year, month, amount, account_id: bill.account_id, paid_on: paidOn });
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
  year: number;
  month: number;
  onCancel: () => void;
  onConfirm: (amount: number, paidOn: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(formatCurrencyInput(bill.estimated_amount));
  const [paidOn, setPaidOn] = useState(todayIso());
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-3">
      <div className="flex gap-2">
        <CurrencyInput value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1" />
        <Input value={paidOn} onChange={(e) => setPaidOn(e.target.value)} type="date" className="flex-1" />
      </div>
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
