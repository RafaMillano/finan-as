import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export function CurrencyInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--color-text-muted)]">
        R$
      </span>
      <input
        inputMode="decimal"
        className={cn(
          "w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] py-2.5 pr-3.5 pl-10 text-sm text-[var(--color-text)] outline-none transition focus:border-[var(--color-primary)]",
          className,
        )}
        {...props}
      />
    </div>
  );
}
