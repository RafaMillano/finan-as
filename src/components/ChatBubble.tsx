import { ProposalCard } from "@/components/ProposalCard";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/types/assistant";

interface ChatBubbleProps {
  message: ChatMessage;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ChatBubble({ message: m, onConfirm, onCancel }: ChatBubbleProps) {
  return (
    <div className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
      {m.proposal ? (
        <ProposalCard proposal={m.proposal} status={m.proposalStatus ?? "pending"} onConfirm={onConfirm} onCancel={onCancel} />
      ) : (
        <div
          className={cn(
            "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm",
            m.role === "user"
              ? "bg-[var(--color-primary)] text-white"
              : "border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]",
          )}
        >
          {m.text}
        </div>
      )}
    </div>
  );
}
