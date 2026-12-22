import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Receipt, Search, Tag, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/Field";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency, formatCurrencyInput, formatDate, parseCurrencyInput, todayIso } from "@/lib/format";
import type { Transaction, TransactionKind } from "@/types/database";

export function Transactions() {
  const { member, members } = useFamily();
  const { accounts, categories, transactions, createTransaction, updateTransaction, deleteTransaction } = useFinanceData();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");

  const memberName = useMemo(() => {
    const map = new Map(members.map((m) => [m.id, m.display_name]));
    return (id: string) => map.get(id) ?? "—";
  }, [members]);

  const categoriesForKind = categories.filter((c) => c.kind === kind);
  const myAccounts = accounts.filter((a) => a.owner_id === member?.id);

  const visibleTransactions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return transactions;
    return transactions.filter((t) => {
      const category = categories.find((c) => c.id === t.category_id);
      const account = accounts.find((a) => a.id === t.account_id);
      return [t.description, category?.name, account?.name]
        .filter(Boolean)
        .some((text) => text!.toLowerCase().includes(term));
    });
  }, [transactions, categories, accounts, search]);

  function resetForm() {
    setEditingId(null);
    setKind("expense");
    setAccountId("");
    setCategoryId("");
    setAmount("");
    setDescription("");
    setOccurredOn(todayIso());
    setError(null);
  }

  function openNew() {
    if (showForm && !editingId) {
      setShowForm(false);
      return;
    }
    resetForm();
    setShowForm(true);
  }

  function openEdit(t: Transaction) {
    setEditingId(t.id);
    setKind(t.kind);
    setAccountId(t.account_id ?? "");
    setCategoryId(t.category_id ?? "");
    setAmount(formatCurrencyInput(t.amount));
    setDescription(t.description ?? "");
    setOccurredOn(t.occurred_on);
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

    setSubmitting(true);
    const payload = {
      account_id: accountId || null,
      category_id: categoryId || null,
      kind,
      amount: numericAmount,
      description: description || null,
      occurred_on: occurredOn,
    };
    const result = editingId
      ? await updateTransaction(editingId, payload)
      : await createTransaction({ ...payload, member_id: member.id });
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    resetForm();
    setShowForm(false);
  }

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
              <Label htmlFor="txAccount">Conta (opcional)</Label>
              <Select id="txAccount" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Sem conta</option>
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

            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={submitting}>
                {editingId ? "Salvar alterações" : "Salvar"}
              </Button>
              {editingId && (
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

      {transactions.length > 0 && (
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
        {transactions.length === 0 && (
          <EmptyState icon={Receipt} title="Nenhum lançamento ainda" description='Adicione um com o botão "Novo" acima.' />
        )}
        {transactions.length > 0 && visibleTransactions.length === 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">Nenhum lançamento encontrado para "{search}".</p>
        )}
        {visibleTransactions.map((t) => {
          const category = categories.find((c) => c.id === t.category_id);
          const account = accounts.find((a) => a.id === t.account_id);
          const isMine = t.member_id === member?.id;
          return (
            <Card
              key={t.id}
              className={`flex items-center justify-between py-3 ${isMine ? "cursor-pointer active:scale-[0.99]" : ""}`}
              onClick={() => isMine && openEdit(t)}
            >
              <div>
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
                        openEdit(t);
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
        })}
      </div>
    </div>
  );
}
