import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import type { ChatMessage, ProposedTransaction } from "@/types/assistant";

function uid() {
  return Math.random().toString(36).slice(2);
}

interface AssistantContextValue {
  messages: ChatMessage[];
  sending: boolean;
  sendMessage: (text: string) => Promise<void>;
  markProposal: (id: string, status: "confirmed" | "cancelled") => void;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: uid(),
      role: "assistant",
      text: "Oi! Me conta um gasto ou uma receita, tipo \"gastei 50 na padaria no cartão\", ou pergunte algo sobre suas finanças.",
    },
  ]);
  const [sending, setSending] = useState(false);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const history = messages
        .filter((m) => m.text)
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text as string }));

      setMessages((prev) => [...prev, { id: uid(), role: "user", text: trimmed }]);
      setSending(true);

      try {
        const { data, error } = await supabase.functions.invoke("assistant", {
          body: { message: trimmed, history },
        });

        if (error || !data || data.type === "error") {
          let detail = data?.text ?? error?.message ?? "erro desconhecido";
          // FunctionsHttpError não traz o corpo da resposta automaticamente — busca ali.
          const ctxResponse = (error as { context?: Response })?.context;
          if (ctxResponse && typeof ctxResponse.json === "function") {
            try {
              const body = await ctxResponse.clone().json();
              if (body?.text) detail = body.text;
            } catch {
              // corpo não era JSON, mantém a mensagem que já tínhamos
            }
          }
          setMessages((prev) => [
            ...prev,
            { id: uid(), role: "assistant", text: `Deu ruim aqui: ${detail}. Tenta de novo?` },
          ]);
          return;
        }

        if (data.type === "proposal") {
          setMessages((prev) => [
            ...prev,
            { id: uid(), role: "assistant", proposal: data.proposal as ProposedTransaction, proposalStatus: "pending" },
          ]);
          return;
        }

        setMessages((prev) => [...prev, { id: uid(), role: "assistant", text: data.text }]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: uid(),
            role: "assistant",
            text: `Deu ruim aqui: ${err instanceof Error ? err.message : "erro desconhecido"}. Tenta de novo?`,
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [messages],
  );

  function markProposal(id: string, status: "confirmed" | "cancelled") {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, proposalStatus: status } : m)));
  }

  return (
    <AssistantContext.Provider value={{ messages, sending, sendMessage, markProposal }}>
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistant() {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error("useAssistant deve ser usado dentro de <AssistantProvider>");
  return ctx;
}
