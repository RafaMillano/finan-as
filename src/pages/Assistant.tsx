import { useEffect, useRef, useState } from "react";
import { Mic, Send, Square } from "lucide-react";
import { useAssistant } from "@/contexts/AssistantContext";
import { useSpeechToText } from "@/hooks/useSpeechToText";
import { useConfirmProposal } from "@/hooks/useConfirmProposal";
import { ChatBubble } from "@/components/ChatBubble";

export function Assistant() {
  const { messages, sending, sendMessage, markProposal } = useAssistant();
  const confirmProposal = useConfirmProposal();
  const { supported: speechSupported, listening, start, stop } = useSpeechToText();
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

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
    <div className="flex flex-col gap-3">
      {messages.map((m) => (
        <ChatBubble
          key={m.id}
          message={m}
          onConfirm={() => m.proposal && confirmProposal(m.id, m.proposal)}
          onCancel={() => markProposal(m.id, "cancelled")}
        />
      ))}
      {sending && (
        <div className="flex justify-start">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text-muted)]">
            Pensando...
          </div>
        </div>
      )}

      <div ref={bottomRef} />

      <div className="sticky bottom-2 flex items-end gap-2 bg-[var(--color-bg)]/95 pt-2 backdrop-blur">
        <textarea
          rows={1}
          className="max-h-24 flex-1 resize-none rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
          placeholder="Gastei 50 na padaria..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        {speechSupported && (
          <button
            onClick={handleMic}
            aria-label={listening ? "Parar gravação" : "Falar"}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition ${listening ? "bg-[var(--color-expense)] text-white" : "bg-black/5 text-[var(--color-text)] dark:bg-white/10"}`}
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
    </div>
  );
}
