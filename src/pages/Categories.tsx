import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Check, Plus, Tag, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { useRecurringBills } from "@/contexts/RecurringBillsContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Field";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency } from "@/lib/format";
import type { Category, TransactionKind } from "@/types/database";

const PALETTE = ["#0f766e", "#7c3aed", "#dc2626", "#0891b2", "#d97706", "#65a30d", "#db2777", "#4338ca"];

export function Categories() {
  const { categories, transactions, createCategory, updateCategory, deleteCategory } = useFinanceData();
  const { bills } = useRecurringBills();
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const incomeCategories = categories.filter((c) => c.kind === "income");

  // Total de todos os tempos (não só do mês) — pra uma categoria nunca parecer
  // "sumida" só porque o uso dela foi num mês diferente do que você está vendo.
  const usageByCategory = useMemo(() => {
    const map = new Map<string, { amount: number; count: number; bills: number }>();
    for (const t of transactions) {
      if (!t.category_id) continue;
      const entry = map.get(t.category_id) ?? { amount: 0, count: 0, bills: 0 };
      entry.amount += t.amount;
      entry.count += 1;
      map.set(t.category_id, entry);
    }
    for (const b of bills) {
      if (!b.category_id) continue;
      const entry = map.get(b.category_id) ?? { amount: 0, count: 0, bills: 0 };
      entry.bills += 1;
      map.set(b.category_id, entry);
    }
    return map;
  }, [transactions, bills]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSubmitting(true);
    const result = await createCategory({
      name: name.trim(),
      kind,
      color: PALETTE[categories.length % PALETTE.length],
    });
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setName("");
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            to="/lancamentos"
            aria-label="Voltar para Lançamentos"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10"
          >
            <ArrowLeft size={18} />
          </Link>
          <h1 className="text-lg font-semibold text-[var(--color-text)]">Categorias</h1>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            setShowForm((v) => !v);
            setError(null);
          }}
        >
          <Plus size={16} /> Nova
        </Button>
      </div>

      {showForm && (
        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="flex rounded-xl border border-[var(--color-border)] p-1 text-sm">
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium ${kind === "expense" ? "bg-[var(--color-expense)] text-white" : "text-[var(--color-text-muted)]"}`}
                onClick={() => setKind("expense")}
              >
                Despesa
              </button>
              <button
                type="button"
                className={`flex-1 rounded-lg py-1.5 font-medium ${kind === "income" ? "bg-[var(--color-income)] text-white" : "text-[var(--color-text-muted)]"}`}
                onClick={() => setKind("income")}
              >
                Receita
              </button>
            </div>
            <div>
              <Label htmlFor="categoryName">Nome</Label>
              <Input
                id="categoryName"
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Pets"
              />
            </div>
            {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}
            <Button type="submit" disabled={submitting}>
              Salvar
            </Button>
          </form>
        </Card>
      )}

      {categories.length === 0 && !showForm && (
        <EmptyState icon={Tag} title="Nenhuma categoria ainda" description='Crie a primeira com o botão "Nova" acima.' />
      )}

      {expenseCategories.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Despesas</h2>
          {expenseCategories.map((c) => (
            <CategoryRow
              key={c.id}
              category={c}
              usage={usageByCategory.get(c.id)}
              onSave={updateCategory}
              onDelete={deleteCategory}
            />
          ))}
        </section>
      )}

      {incomeCategories.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Receitas</h2>
          {incomeCategories.map((c) => (
            <CategoryRow
              key={c.id}
              category={c}
              usage={usageByCategory.get(c.id)}
              onSave={updateCategory}
              onDelete={deleteCategory}
            />
          ))}
        </section>
      )}
    </div>
  );
}

function CategoryRow({
  category,
  usage,
  onSave,
  onDelete,
}: {
  category: Category;
  usage?: { amount: number; count: number; bills: number };
  onSave: (id: string, input: Pick<Category, "name" | "color">) => Promise<{ error: string | null }>;
  onDelete: (id: string) => Promise<{ error: string | null }>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [submitting, setSubmitting] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setSubmitting(true);
    const result = await onSave(category.id, { name: name.trim(), color: category.color });
    setSubmitting(false);
    if (!result.error) setEditing(false);
  }

  const parts: string[] = [];
  if (usage?.count) parts.push(`${formatCurrency(usage.amount)} · ${usage.count} lançamento${usage.count > 1 ? "s" : ""}`);
  if (usage?.bills) parts.push(`${usage.bills} conta${usage.bills > 1 ? "s" : ""} fixa${usage.bills > 1 ? "s" : ""}`);
  const usageLabel = parts.length > 0 ? parts.join(" · ") : "Nenhum lançamento ainda";

  return (
    <Card className="flex items-center justify-between py-2.5">
      <div className="flex items-center gap-2.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
        <div>
          {editing ? (
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") {
                  setName(category.name);
                  setEditing(false);
                }
              }}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
            />
          ) : (
            <button className="text-sm text-[var(--color-text)]" onClick={() => setEditing(true)}>
              {category.name}
            </button>
          )}
          {!editing && <p className="text-xs text-[var(--color-text-muted)]">{usageLabel}</p>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        {editing ? (
          <>
            <button onClick={save} disabled={submitting} className="text-[var(--color-income)]" aria-label="Salvar">
              <Check size={16} />
            </button>
            <button
              onClick={() => {
                setName(category.name);
                setEditing(false);
              }}
              className="text-[var(--color-text-muted)]"
              aria-label="Cancelar"
            >
              <X size={16} />
            </button>
          </>
        ) : (
          <button
            onClick={() => onDelete(category.id)}
            className="text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
            aria-label="Excluir categoria"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </Card>
  );
}
