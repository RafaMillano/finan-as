import { ChevronLeft, ChevronRight } from "lucide-react";
import { MONTH_NAMES, shiftMonth } from "@/lib/month";

interface MonthNavigatorProps {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
}

export function MonthNavigator({ year, month, onChange }: MonthNavigatorProps) {
  function go(delta: number) {
    const next = shiftMonth(year, month, delta);
    onChange(next.year, next.month);
  }

  return (
    <div className="flex items-center justify-between">
      <button
        onClick={() => go(-1)}
        aria-label="Mês anterior"
        className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
      >
        <ChevronLeft size={18} />
      </button>
      <p className="text-sm font-semibold text-[var(--color-text)]">
        {MONTH_NAMES[month - 1]} {year}
      </p>
      <button
        onClick={() => go(1)}
        aria-label="Próximo mês"
        className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
