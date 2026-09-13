import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ProposalStatus, ProposedTransaction } from "@/types/assistant";

interface ProposalCardProps {
  proposal: ProposedTransaction;
  status: ProposalStatus;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ProposalCard({ proposal, status, onConfirm, onCancel }: ProposalCardProps) {
  const isIncome = proposal.kind === "income";

  return (
    <div className="w-full max-w-[85%] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
      <div className="flex items-center justify-between">
        <span
          className="rounded-full px-2 py-0.5 text-xs font-medium"
          style={{
            color: isIncome ? "var(--color-income)" : "var(--color-expense)",
            background: isIncome ? "color-mix(in srgb, var(--color-income) 15%, transparent)" : "color-mix(in srgb, var(--color-expense) 15%, transparent)",
          }}
        >
          {isIncome ? "Receita" : "Despesa"}
        </span>
        <span className="font-display tabular-nums text-lg font-bold text-[var(--color-text)]">
          {formatCurrency(proposal.amount)}
        </span>
      </div>

      <dl className="mt-3 space-y-1 text-sm text-[var(--color-text-muted)]">
        <div className="flex justify-between">
          <dt>Conta</dt>
          <dd className="text-[var(--color-text)]">{proposal.account_name}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Categoria</dt>
          <dd className="text-[var(--color-text)]">{proposal.category_name ?? "Sem categoria"}</dd>
        </div>
        {proposal.description && (
          <div className="flex justify-between">
            <dt>Descrição</dt>
            <dd className="text-[var(--color-text)]">{proposal.description}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt>Data</dt>
          <dd className="text-[var(--color-text)]">{formatDate(proposal.occurred_on)}</dd>
        </div>
      </dl>

      {status === "pending" && (
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={onConfirm}>
            <Check size={16} /> Confirmar
          </Button>
          <Button variant="secondary" className="flex-1" onClick={onCancel}>
            <X size={16} /> Cancelar
          </Button>
        </div>
      )}
      {status === "confirmed" && <p className="mt-3 text-xs font-medium text-[var(--color-income)]">Lançado ✓</p>}
      {status === "cancelled" && <p className="mt-3 text-xs font-medium text-[var(--color-text-muted)]">Cancelado</p>}
    </div>
  );
}
