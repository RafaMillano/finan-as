import { useState } from "react";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { Button } from "@/components/ui/Button";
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
        <div className="flex flex-col gap-2">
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
          />
          {error && <p className="text-xs text-[var(--color-expense)]">{error}</p>}
          <div className="flex gap-2">
            <Button type="button" className="flex-1" disabled={submitting || !newName.trim()} onClick={confirmNew}>
              Criar categoria
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => {
                setCreating(false);
                setNewName("");
                setError(null);
              }}
            >
              Voltar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
