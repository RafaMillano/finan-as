import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CalendarClock, Check, Plus, Undo2 } from "lucide-react";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { useRecurringBills } from "@/contexts/RecurringBillsContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/Field";
import { MonthNavigator } from "@/components/MonthNavigator";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency, todayIso } from "@/lib/format";
import { currentYearMonth, installmentNumber } from "@/lib/month";
import type { RecurringBill } from "@/types/database";

export function RecurringBills() {
  const { member } = useFamily();
  const { accounts, categories } = useFinanceData();
  const { loading, bills, payments, createBill, deactivateBill, markPaid, undoPayment } = useRecurringBills();
  const [{ year, month }, setViewedMonth] = useState(currentYearMonth());
  const [showForm, setShowForm] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  const myAccounts = accounts.filter((a) => a.owner_id === member?.id);
  const expenseCategories = categories.filter((c) => c.kind === "expense");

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

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const installments = Number(form.get("total_installments"));
    const result = await createBill({
      name: String(form.get("name")),
      account_id: String(form.get("account_id")),
      category_id: (form.get("category_id") as string) || null,
      estimated_amount: Number(String(form.get("estimated_amount")).replace(",", ".")) || 0,
      due_day: Number(form.get("due_day")) || 1,
      total_installments: installments > 0 ? installments : null,
    });
    if (!result.error) {
      e.currentTarget.reset();
      setShowForm(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Contas fixas</h1>
        <Button variant="secondary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> Nova
        </Button>
      </div>

      {showForm && (
        <Card>
          {myAccounts.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Crie uma conta sua em "Contas" primeiro.</p>
          ) : (
            <form onSubmit={handleCreate} className="flex flex-col gap-3">
              <div>
                <Label htmlFor="name">Nome</Label>
                <Input id="name" name="name" required placeholder="Ex: Aluguel" />
              </div>
              <div>
                <Label htmlFor="estimated_amount">Valor estimado</Label>
                <Input id="estimated_amount" name="estimated_amount" inputMode="decimal" required placeholder="0,00" />
              </div>
              <div>
                <Label htmlFor="due_day">Dia do vencimento</Label>
                <Input id="due_day" name="due_day" type="number" min={1} max={31} required defaultValue={5} />
              </div>
              <div>
                <Label htmlFor="total_installments">Número de parcelas (opcional)</Label>
                <Input
                  id="total_installments"
                  name="total_installments"
                  type="number"
                  min={1}
                  placeholder="Deixe em branco se não for parcelado"
                />
              </div>
              <div>
                <Label htmlFor="account_id">Paga com</Label>
                <Select id="account_id" name="account_id" required>
                  {myAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="category_id">Categoria</Label>
                <Select id="category_id" name="category_id">
                  <option value="">Sem categoria</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit">Salvar</Button>
            </form>
          )}
        </Card>
      )}

      <Card>
        <MonthNavigator year={year} month={month} onChange={(y, m) => setViewedMonth({ year: y, month: m })} />
      </Card>

      <div className="flex flex-col gap-2">
        {!loading && bills.length === 0 && (
          <EmptyState
            icon={CalendarClock}
            title="Nenhuma conta fixa ainda"
            description="Cadastre aluguel, energia, água... e acompanhe o que falta pagar todo mês."
          />
        )}
        {!loading && bills.length > 0 && visibleBills.length === 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">Nenhuma conta fixa neste mês.</p>
        )}
        {visibleBills.map(({ bill, installment }) => {
          const payment = paymentFor(bill.id);
          const overdue = !payment && isCurrentMonth && today > bill.due_day;
          const isPaying = payingBillId === bill.id;

          return (
            <Card key={bill.id} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[var(--color-text)]">{bill.name}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Vence dia {bill.due_day} · {formatCurrency(bill.estimated_amount)}
                    {bill.total_installments ? ` · Parcela ${installment}/${bill.total_installments}` : ""}
                  </p>
                </div>
                <StatusBadge paid={!!payment} overdue={overdue} />
              </div>

              {payment ? (
                <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                  <span>Pago: {formatCurrency(payment.amount)}</span>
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
                    <Check size={16} /> Marcar como pago
                  </Button>
                  {accounts.find((a) => a.id === bill.account_id)?.owner_id === member?.id && (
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

function StatusBadge({ paid, overdue }: { paid: boolean; overdue: boolean }) {
  if (paid) {
    return (
      <span className="rounded-full bg-[color-mix(in_srgb,var(--color-income)_15%,transparent)] px-2 py-0.5 text-xs font-medium text-[var(--color-income)]">
        Pago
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
  const [amount, setAmount] = useState(String(bill.estimated_amount).replace(".", ","));
  const [paidOn, setPaidOn] = useState(todayIso());
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-3">
      <div className="flex gap-2">
        <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="flex-1" />
        <Input value={paidOn} onChange={(e) => setPaidOn(e.target.value)} type="date" className="flex-1" />
      </div>
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={submitting}
          onClick={async () => {
            setSubmitting(true);
            await onConfirm(Number(amount.replace(",", ".")) || 0, paidOn);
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
