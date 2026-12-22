import { useState, type FormEvent } from "react";
import { Plus, Trash2, Wallet } from "lucide-react";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/Field";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency, parseCurrencyInput } from "@/lib/format";
import { ACCOUNT_TYPE_ICONS } from "@/lib/account-icon";
import { currentYearMonth, monthKey as toMonthKey } from "@/lib/month";
import { ACCOUNT_TYPE_LABELS, type AccountType, type Visibility } from "@/types/database";

const ACCOUNT_COLORS = ["#0f766e", "#7c3aed", "#dc2626", "#0891b2", "#d97706", "#65a30d"];

export function Accounts() {
  const { member } = useFamily();
  const { accounts, transactions, balances, createAccount, deleteAccount } = useFinanceData();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("conta_corrente");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [initialBalance, setInitialBalance] = useState("");
  const [invoiceDueDay, setInvoiceDueDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const currentMonthKey = toMonthKey(currentYearMonth().year, currentYearMonth().month);

  function currentInvoice(accountId: string) {
    return transactions
      .filter((t) => t.account_id === accountId && t.kind === "expense" && t.occurred_on.startsWith(currentMonthKey))
      .reduce((sum, t) => sum + t.amount, 0);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!member) return;
    setError(null);
    setSubmitting(true);

    const result = await createAccount({
      name,
      type,
      visibility,
      color: ACCOUNT_COLORS[accounts.length % ACCOUNT_COLORS.length],
      initial_balance: parseCurrencyInput(initialBalance),
      owner_id: member.id,
      invoice_due_day: type === "cartao_credito" && invoiceDueDay ? Number(invoiceDueDay) : null,
    });

    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setName("");
    setInitialBalance("");
    setInvoiceDueDay("");
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Contas</h1>
        <Button variant="secondary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> Nova conta
        </Button>
      </div>

      {showForm && (
        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div>
              <Label htmlFor="accountName">Nome</Label>
              <Input id="accountName" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Nubank" />
            </div>
            <div>
              <Label htmlFor="accountType">Tipo</Label>
              <Select id="accountType" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="initialBalance">Saldo inicial</Label>
              <CurrencyInput
                id="initialBalance"
                placeholder="0,00"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
              />
            </div>
            {type === "cartao_credito" && (
              <div>
                <Label htmlFor="invoiceDueDay">Dia de vencimento da fatura (opcional)</Label>
                <Input
                  id="invoiceDueDay"
                  type="number"
                  min={1}
                  max={31}
                  placeholder="Ex: 10"
                  value={invoiceDueDay}
                  onChange={(e) => setInvoiceDueDay(e.target.value)}
                />
              </div>
            )}
            <div>
              <Label htmlFor="visibility">Visibilidade</Label>
              <Select id="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as Visibility)}>
                <option value="private">Privada (só eu vejo)</option>
                <option value="shared">Compartilhada (a família vê)</option>
              </Select>
            </div>

            {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}

            <Button type="submit" disabled={submitting}>
              Salvar
            </Button>
          </form>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {accounts.length === 0 && (
          <EmptyState icon={Wallet} title="Nenhuma conta ainda" description="Crie a primeira com o botão acima." />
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
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {ACCOUNT_TYPE_LABELS[account.type]} · {account.visibility === "shared" ? "Compartilhada" : "Privada"}
                  </p>
                  {account.type === "cartao_credito" && account.invoice_due_day && (
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Fatura deste mês: {formatCurrency(currentInvoice(account.id))} · vence dia {account.invoice_due_day}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-sm font-semibold tabular-nums text-[var(--color-text)]">
                  {formatCurrency(balances.get(account.id) ?? 0)}
                </p>
                {account.owner_id === member?.id && (
                  <button
                    onClick={() => deleteAccount(account.id)}
                    className="text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
                    aria-label="Excluir conta"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
