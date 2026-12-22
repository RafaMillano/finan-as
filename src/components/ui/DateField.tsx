import { useEffect, useRef } from "react";
import { Input } from "@/components/ui/Field";
import { todayIso } from "@/lib/format";

const WEEKDAY_LETTERS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function shiftDay(iso: string, delta: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

// Trilho de dias do mês que rola na horizontal — mais rápido de escolher no
// celular do que abrir o calendário nativo toda vez. "Hoje"/"Ontem" cobrem o
// caso mais comum; o campo de data ao lado serve pra pular pra outro mês.
export function DateField({ id, value, onChange }: { id?: string; value: string; onChange: (iso: string) => void }) {
  const [year, month, day] = value.split("-").map(Number);
  const total = daysInMonth(year, month);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => onChange(todayIso())}
          className="rounded-lg border border-[var(--color-border)] px-2.5 py-1 font-medium text-[var(--color-primary)]"
        >
          Hoje
        </button>
        <button
          type="button"
          onClick={() => onChange(shiftDay(todayIso(), -1))}
          className="rounded-lg border border-[var(--color-border)] px-2.5 py-1 font-medium text-[var(--color-primary)]"
        >
          Ontem
        </button>
        <Input
          id={id}
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="ml-auto w-auto flex-none px-2 py-1 text-xs"
        />
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {Array.from({ length: total }, (_, i) => i + 1).map((d) => {
          const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const isSelected = d === day;
          const weekday = WEEKDAY_LETTERS[new Date(year, month - 1, d).getDay()];
          return (
            <button
              key={d}
              ref={isSelected ? selectedRef : undefined}
              type="button"
              onClick={() => onChange(iso)}
              className={`flex h-12 w-10 shrink-0 flex-col items-center justify-center rounded-xl border text-xs font-medium transition ${
                isSelected
                  ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                  : "border-[var(--color-border)] text-[var(--color-text-muted)]"
              }`}
            >
              <span>{d}</span>
              <span className="text-[9px] opacity-80">{weekday}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
