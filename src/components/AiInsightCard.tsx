import { useEffect, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Card } from "@/components/ui/Card";

interface AiInsightCardProps {
  year: number;
  month: number;
}

export function AiInsightCard({ year, month }: AiInsightCardProps) {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(force: boolean) {
    setLoading(true);
    setError(null);
    const { data, error: invokeError } = await supabase.functions.invoke("monthly-insight", {
      body: { year, month, force },
    });
    setLoading(false);

    if (invokeError || !data || data.error) {
      setError(data?.error ?? invokeError?.message ?? "Não consegui gerar a análise agora.");
      return;
    }
    setContent(data.content);
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
          <Sparkles size={13} className="text-[var(--color-primary)]" />
          Análise da IA
        </div>
        {!loading && (
          <button
            onClick={() => load(true)}
            aria-label="Atualizar análise"
            className="flex items-center gap-1 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <RefreshCw size={12} /> Atualizar
          </button>
        )}
      </div>

      {loading && <p className="text-sm text-[var(--color-text-muted)]">Analisando seu mês...</p>}
      {!loading && error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}
      {!loading && !error && content && (
        <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--color-text)]">{content}</p>
      )}
    </Card>
  );
}
