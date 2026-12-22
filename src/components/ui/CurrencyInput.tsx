import type { ChangeEvent, InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

// Máscara "de trás pra frente": o que a pessoa digita vira sempre os
// centavos, como em app de banco (digitar 1234 vira 12,34; 300000 vira
// 3.000,00).
function maskAmount(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  const padded = digits.padStart(3, "0");
  const cents = padded.slice(-2);
  const reaisDigits = padded.slice(0, -2);
  const reais = Number(reaisDigits).toLocaleString("pt-BR");
  return `${reais},${cents}`;
}

export function CurrencyInput({ className, onChange, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const masked = maskAmount(e.target.value);
    e.target.value = masked;
    const end = masked.length;
    e.target.setSelectionRange(end, end);
    onChange?.(e);
  }

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--color-text-muted)]">
        R$
      </span>
      <input
        inputMode="numeric"
        onChange={handleChange}
        className={cn(
          "w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] py-2.5 pr-3.5 pl-10 text-sm text-[var(--color-text)] outline-none transition focus:border-[var(--color-primary)]",
          className,
        )}
        {...props}
      />
    </div>
  );
}
