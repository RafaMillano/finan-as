import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Field";

export function MfaChallengeScreen({ onVerified }: { onVerified: () => void }) {
  const { signOut } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (factorsError || !factor) {
      setError("Não achei seu fator de verificação. Tenta sair e entrar de novo.");
      setSubmitting(false);
      return;
    }

    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (challengeError || !challenge) {
      setError(challengeError?.message ?? "Erro ao iniciar a verificação.");
      setSubmitting(false);
      return;
    }

    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: factor.id,
      challengeId: challenge.id,
      code: code.trim(),
    });

    setSubmitting(false);

    if (verifyError) {
      setError("Código inválido ou expirado. Tenta de novo.");
      return;
    }

    onVerified();
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
            <ShieldCheck size={22} />
          </span>
          <h1 className="mt-3 text-lg font-semibold text-[var(--color-text)]">Verificação em duas etapas</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            Digite o código de 6 dígitos do seu app autenticador.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <Label htmlFor="mfaCode">Código</Label>
              <Input
                id="mfaCode"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                className="text-center text-lg tracking-[0.3em]"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>

            {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}

            <Button type="submit" disabled={submitting || code.length !== 6}>
              Confirmar
            </Button>
          </form>
        </Card>

        <button
          className="mt-4 w-full text-center text-sm text-[var(--color-text-muted)] underline-offset-2 hover:underline"
          onClick={signOut}
        >
          Sair e entrar com outra conta
        </button>
      </div>
    </div>
  );
}
