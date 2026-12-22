import { useState, type FormEvent } from "react";
import { ArrowDownCircle, ArrowUpCircle, PiggyBank, Plus, Trash2 } from "lucide-react";
import { useGoals } from "@/contexts/GoalsContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Field";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { EmptyState } from "@/components/EmptyState";
import { formatCurrency, parseCurrencyInput, todayIso } from "@/lib/format";
import type { Goal, GoalContributionKind } from "@/types/database";

const PALETTE = ["#0f766e", "#7c3aed", "#dc2626", "#0891b2", "#d97706", "#65a30d", "#db2777", "#4338ca"];

export function Goals() {
  const { loading, goals, savedByGoal, createGoal, archiveGoal, contribute } = useGoals();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [movingGoal, setMovingGoal] = useState<{ goal: Goal; kind: GoalContributionKind } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSubmitting(true);
    const result = await createGoal({
      name: name.trim(),
      color: PALETTE[goals.length % PALETTE.length],
      target_amount: targetAmount ? parseCurrencyInput(targetAmount) || null : null,
    });
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setName("");
    setTargetAmount("");
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Caixinhas</h1>
        <Button variant="secondary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> Nova
        </Button>
      </div>

      <p className="text-xs text-[var(--color-text-muted)]">
        Guarde dinheiro separado para um objetivo (viagem, carro novo...). Isso não mexe no saldo das suas contas — é
        só um controle do quanto você já separou.
      </p>

      {showForm && (
        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div>
              <Label htmlFor="goalName">Nome</Label>
              <Input
                id="goalName"
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Viagem para a praia"
              />
            </div>
            <div>
              <Label htmlFor="goalTarget">Meta (opcional)</Label>
              <CurrencyInput
                id="goalTarget"
                placeholder="0,00"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
              />
            </div>
            {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}
            <Button type="submit" disabled={submitting}>
              Salvar
            </Button>
          </form>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {!loading && goals.length === 0 && (
          <EmptyState icon={PiggyBank} title="Nenhuma caixinha ainda" description='Crie a primeira com o botão "Nova" acima.' />
        )}
        {goals.map((goal) => {
          const saved = savedByGoal.get(goal.id) ?? 0;
          const pct = goal.target_amount ? Math.min(100, Math.round((saved / goal.target_amount) * 100)) : null;
          const isMoving = movingGoal?.goal.id === goal.id;

          return (
            <Card key={goal.id} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: goal.color }} />
                  <p className="text-sm font-medium text-[var(--color-text)]">{goal.name}</p>
                </div>
                <button
                  onClick={() => archiveGoal(goal.id)}
                  className="text-[var(--color-text-muted)] hover:text-[var(--color-expense)]"
                  aria-label="Excluir caixinha"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div>
                <div className="mb-1 flex items-baseline justify-between">
                  <p className="font-display tabular-nums text-xl font-bold text-[var(--color-text)]">
                    {formatCurrency(saved)}
                  </p>
                  {goal.target_amount && (
                    <p className="text-xs text-[var(--color-text-muted)]">de {formatCurrency(goal.target_amount)}</p>
                  )}
                </div>
                {pct !== null && (
                  <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10">
                    <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: goal.color }} />
                  </div>
                )}
              </div>

              {isMoving ? (
                <ContributionForm
                  kind={movingGoal.kind}
                  onCancel={() => setMovingGoal(null)}
                  onConfirm={async (amount, occurredOn) => {
                    await contribute(goal.id, { kind: movingGoal.kind, amount, occurred_on: occurredOn });
                    setMovingGoal(null);
                  }}
                />
              ) : (
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => setMovingGoal({ goal, kind: "deposito" })}>
                    <ArrowDownCircle size={16} /> Guardar
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1"
                    disabled={saved <= 0}
                    onClick={() => setMovingGoal({ goal, kind: "retirada" })}
                  >
                    <ArrowUpCircle size={16} /> Resgatar
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function ContributionForm({
  kind,
  onCancel,
  onConfirm,
}: {
  kind: GoalContributionKind;
  onCancel: () => void;
  onConfirm: (amount: number, occurredOn: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-3">
      <p className="text-xs font-medium text-[var(--color-text-muted)]">
        {kind === "deposito" ? "Quanto você quer guardar?" : "Quanto você quer resgatar?"}
      </p>
      <div className="flex gap-2">
        <CurrencyInput autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1" />
        <Input value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} type="date" className="flex-1" />
      </div>
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={submitting || !amount}
          onClick={async () => {
            setSubmitting(true);
            await onConfirm(parseCurrencyInput(amount), occurredOn);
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
