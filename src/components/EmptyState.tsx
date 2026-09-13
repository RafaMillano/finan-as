import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
}

export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--color-border)] px-6 py-8 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
        <Icon size={20} />
      </span>
      <p className="text-sm font-medium text-[var(--color-text)]">{title}</p>
      {description && <p className="text-xs text-[var(--color-text-muted)]">{description}</p>}
    </div>
  );
}
