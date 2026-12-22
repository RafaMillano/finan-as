import { useEffect, useRef } from "react";

// Trilho de dias (1 a 31) pra escolher o dia de vencimento de uma conta fixa
// — mesmo visual do DateField, mas sem mês/semana (vencimento é só "todo dia
// X", não uma data exata).
export function DueDayField({ id, value, onChange }: { id?: string; value: number; onChange: (day: number) => void }) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);

  return (
    <div id={id} className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1">
      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
        const isSelected = d === value;
        return (
          <button
            key={d}
            ref={isSelected ? selectedRef : undefined}
            type="button"
            onClick={() => onChange(d)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-medium transition ${
              isSelected
                ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                : "border-[var(--color-border)] text-[var(--color-text-muted)]"
            }`}
          >
            {d}
          </button>
        );
      })}
    </div>
  );
}
