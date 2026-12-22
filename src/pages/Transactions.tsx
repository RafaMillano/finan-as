import { useMemo, useState, type FormEvent } from "react";
import { Plus, Receipt, Trash2 } from "lucide-react";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/Field";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency, formatDate, todayIso } from "@/lib/format";
import type { TransactionKind } from "@/types/database";

export function Transactions() {
  const { member, members } = useFamily();
  const { accounts, categories, transactions, createTransaction, deleteTransaction } = useFinanceData();
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const memberName = useMemo(() => {
    const map = new Map(members.map((m) => [m.id, m.display_name]));
    return (id: string) => map.get(id) ?? "—";
  }, [members]);

  const categoriesForKind = categories.filter((c) => c.kind === kind);
  const myAccounts = accounts.filter((a) => a.owner_id === member?.id);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!member) return;
    setError(null);

    const numericAmount = Number(amount.replace(",", "."));
    if (!accountId || !numericAmount || numericAmount <= 0) {
      setError("Preencha a conta e um valor válido.");
      return;
    }

    setSubmitting(true);
    const result = await createTransaction({
      account_id: accountId,
      category_id: categoryId || null,
      kind,
      amount: numericAmount,
      description: description || null,
      occurred_on: occurredOn,
      member_id: member.id,
    });
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    setAmount("");
    setDescription("");
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Lançamentos</h1>
        <Button variant="secondary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> Novo
        </Button>
      </div>

      {showForm && (
        <Card>
          {myAccounts.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Crie uma conta sua em "Contas" antes de lançar uma transação.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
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

              <div>
                <Label htmlFor="txAccount">Conta</Label>
                <Select id="txAccount" required value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">Selecione</option>
                  {myAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="txCategory">Categoria</Label>
                <Select id="txCategory" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Sem categoria</option>
                  {categoriesForKind.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="txAmount">Valor</Label>
                <CurrencyInput
                  id="txAmount"
                  required
                  placeholder="0,00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="txDescription">Descrição (opcional)</Label>
                <Input id="txDescription" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>

              <div>
                <Label htmlFor="txDate">Data</Label>
                <Input
                  id="txDate"
                  type="date"
                  required
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                />
              </div>

              {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}

              <Button type="submit" disabled={submitting}>
                Salvar
              </Button>
            </form>
          )}
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {transactions.length === 0 && (
          <EmptyState icon={Receipt} title="Nenhum lançamento ainda" description='Adicione um com o botão "Novo" acima.' />
        )}
        {transactions.map((t) => {
          const category = categories.find((c) => c.id === t.category_id);
          const account = accounts.find((a) => a.id === t.account_id);
          return (
            <Card key={t.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm text-[var(--color-text)]">{t.description || category?.name || "—"}</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {formatDate(t.occurred_on)} · {account?.name} · {memberName(t.member_id)}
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
                {t.member_id === member?.id && (
                  <button
                    onClick={() => deleteTransaction(t.id)}
                    className="text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
                    aria-label="Excluir lançamento"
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
