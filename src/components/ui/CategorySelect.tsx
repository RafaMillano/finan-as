import { useState } from "react";
import { Check, X } from "lucide-react";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { Input, Label, Select } from "@/components/ui/Field";
import type { TransactionKind } from "@/types/database";

const PALETTE = ["#0f766e", "#7c3aed", "#dc2626", "#0891b2", "#d97706", "#65a30d", "#db2777", "#4338ca"];
const NEW_VALUE = "__nova__";

// Select de categoria com atalho pra criar uma categoria nova sem sair do
// formulário — escolher "+ Nova categoria" abre um campinho de nome ali mesmo.
export function CategorySelect({
  id,
  kind,
  value,
  onChange,
  label = "Categoria",
}: {
  id?: string;
  kind: TransactionKind;
  value: string;
  onChange: (categoryId: string) => void;
  label?: string;
}) {
  const { categories, createCategory } = useFinanceData();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoriesForKind = categories.filter((c) => c.kind === kind);

  async function confirmNew() {
    if (!newName.trim()) return;
    setSubmitting(true);
    setError(null);
    const result = await createCategory({
      name: newName.trim(),
      kind,
      color: PALETTE[categories.length % PALETTE.length],
    });
    setSubmitting(false);
    if (result.error || !result.category) {
      setError(result.error ?? "Erro ao criar categoria");
      return;
    }
    onChange(result.category.id);
    setCreating(false);
    setNewName("");
  }

  return (
    <div>
      {label && <Label htmlFor={id}>{label}</Label>}
      {!creating ? (
        <Select
          id={id}
          value={value}
          onChange={(e) => {
            if (e.target.value === NEW_VALUE) {
              setCreating(true);
              return;
            }
            onChange(e.target.value);
          }}
        >
          <option value="">Sem categoria</option>
          {categoriesForKind.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW_VALUE}>+ Nova categoria...</option>
        </Select>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <Input
              autoFocus
              placeholder="Nome da nova categoria"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmNew();
                }
                if (e.key === "Escape") {
                  setCreating(false);
                  setNewName("");
                  setError(null);
                }
              }}
              className="flex-1"
            />
            <button
              type="button"
              onClick={confirmNew}
              disabled={submitting || !newName.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white disabled:opacity-50"
              aria-label="Criar categoria"
            >
              <Check size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setNewName("");
                setError(null);
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] text-[var(--color-text-muted)]"
              aria-label="Cancelar"
            >
              <X size={16} />
            </button>
          </div>
          {error && <p className="text-xs text-[var(--color-expense)]">{error}</p>}
        </div>
      )}
    </div>
  );
}
