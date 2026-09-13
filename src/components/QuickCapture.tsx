import { useState } from "react";
import { Mic, Send, Sparkles, Square } from "lucide-react";
import { useAssistant } from "@/contexts/AssistantContext";
import { useSpeechToText } from "@/hooks/useSpeechToText";
import { useConfirmProposal } from "@/hooks/useConfirmProposal";
import { ChatBubble } from "@/components/ChatBubble";
import { Card } from "@/components/ui/Card";

export function QuickCapture() {
  const { messages, sending, sendMessage, markProposal } = useAssistant();
  const confirmProposal = useConfirmProposal();
  const { supported: speechSupported, listening, start, stop } = useSpeechToText();
  const [input, setInput] = useState("");
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  const hasInteracted = messages.some((m) => m.role === "user");
  const candidate = hasInteracted ? messages[messages.length - 1] : null;
  const lastMessage = candidate?.id === dismissedId ? null : candidate;

  function handleSend() {
    if (!input.trim() || sending) return;
    sendMessage(input);
    setInput("");
  }

  function handleMic() {
    if (listening) {
      stop();
      return;
    }
    start((transcript) => setInput((prev) => (prev ? `${prev} ${transcript}` : transcript)));
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
        <Sparkles size={13} className="text-[var(--color-primary)]" />
        Lançar com IA
      </div>
      <div className="flex items-center gap-2">
        <input
          className="h-11 flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
          placeholder="Gastei 50 na padaria..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        {speechSupported && (
          <button
            onClick={handleMic}
            aria-label={listening ? "Parar gravação" : "Falar"}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${listening ? "bg-[var(--color-expense)] text-white" : "bg-black/5 text-[var(--color-text)] dark:bg-white/10"}`}
          >
            {listening ? <Square size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button
          onClick={handleSend}
          disabled={sending || !input.trim()}
          aria-label="Enviar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white transition active:scale-95 disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </div>

      {sending && <p className="text-xs text-[var(--color-text-muted)]">Pensando...</p>}

      {lastMessage && !sending && (
        <ChatBubble
          message={lastMessage}
          onConfirm={async () => {
            if (!lastMessage.proposal) return;
            await confirmProposal(lastMessage.id, lastMessage.proposal);
            setDismissedId(lastMessage.id);
          }}
          onCancel={() => {
            markProposal(lastMessage.id, "cancelled");
            setDismissedId(lastMessage.id);
          }}
        />
      )}
    </Card>
  );
}
