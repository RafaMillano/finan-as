import { AlertTriangle, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/EmptyState";
import { getCategoryIcon } from "@/lib/category-icon";
import { formatCurrency } from "@/lib/format";
import type { CategoryBreakdownRow } from "@/lib/category-breakdown";

// Lista de categorias com barra em duas cores: parte sólida = já pago/recebido
// (lançamentos), parte mais clara = previsto (contas fixas ainda pendentes).
export function CategoryBreakdownCard({
  rows,
  kind,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  overspendByCategory,
}: {
  rows: CategoryBreakdownRow[];
  kind: "expense" | "income";
  emptyIcon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  overspendByCategory?: Map<string, number>;
}) {
  const max = rows[0]?.amount ?? 0;
  const isExpense = kind === "expense";
  const defaultColor = isExpense ? "#64748b" : "var(--color-income)";
  const pendingWord = isExpense ? "a pagar" : "a receber";
  const paidWord = isExpense ? "pago" : "recebido";

  return (
    <Card className="flex flex-col gap-3">
      {rows.length === 0 && <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />}
      {rows.map(({ categoryId, amount, paid, pending, category }) => {
        const Icon = getCategoryIcon(category?.name);
        const color = category?.color ?? defaultColor;
        const paidPct = max ? (paid / max) * 100 : 0;
        const pendingPct = max ? (pending / max) * 100 : 0;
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
                  {overspendByCategory?.has(categoryId) && (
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
                  {paid > 0
                    ? `${formatCurrency(paid)} ${paidWord} · ${formatCurrency(pending)} ${pendingWord}`
                    : `${formatCurrency(pending)} ${pendingWord}`}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
