import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MONTH_NAMES, shiftMonth } from "@/lib/month";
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

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

// Trilho de dias do mês que rola na horizontal — mais rápido de escolher no
// celular do que abrir o calendário nativo toda vez. "Hoje"/"Ontem" cobrem o
// caso mais comum; as setas ao lado do mês servem pra pular pra outro mês
// (sem depender do calendário nativo do navegador, que varia de tamanho e
// estourava a tela em telas estreitas).
export function DateField({ id, value, onChange }: { id?: string; value: string; onChange: (iso: string) => void }) {
  const [year, month, day] = value.split("-").map(Number);
  const total = daysInMonth(year, month);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);

  function changeMonth(delta: number) {
    const shifted = shiftMonth(year, month, delta);
    const clampedDay = Math.min(day, daysInMonth(shifted.year, shifted.month));
    onChange(`${shifted.year}-${pad2(shifted.month)}-${pad2(clampedDay)}`);
  }

  return (
    <div id={id} className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <div className="flex gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => onChange(todayIso())}
            className="shrink-0 rounded-lg border border-[var(--color-border)] px-2.5 py-1 font-medium text-[var(--color-primary)]"
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => onChange(shiftDay(todayIso(), -1))}
            className="shrink-0 rounded-lg border border-[var(--color-border)] px-2.5 py-1 font-medium text-[var(--color-primary)]"
          >
            Ontem
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1 text-xs text-[var(--color-text-muted)]">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            aria-label="Mês anterior"
            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="w-20 text-center font-medium text-[var(--color-text)]">
            {MONTH_NAMES[month - 1].slice(0, 3)}/{year}
          </span>
          <button
            type="button"
            onClick={() => changeMonth(1)}
            aria-label="Próximo mês"
            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1">
        {Array.from({ length: total }, (_, i) => i + 1).map((d) => {
          const iso = `${year}-${pad2(month)}-${pad2(d)}`;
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
