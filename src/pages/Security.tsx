import { useEffect, useState, type FormEvent } from "react";
import type { Factor } from "@supabase/supabase-js";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Field";

type EnrollState = {
  factorId: string;
  qrCode: string;
  secret: string;
};

export function Security() {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState(true);
  const [enroll, setEnroll] = useState<EnrollState | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function loadFactors() {
    setLoading(true);
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors(data?.totp ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadFactors();
  }, []);

  const verifiedFactor = factors.find((f) => f.status === "verified");

  async function startEnroll() {
    setError(null);
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Junto ${new Date().toISOString().slice(0, 10)}`,
    });
    if (enrollError || !data) {
      setError(enrollError?.message ?? "Não consegui iniciar a ativação.");
      return;
    }
    setEnroll({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
  }

  async function cancelEnroll() {
    if (enroll) await supabase.auth.mfa.unenroll({ factorId: enroll.factorId });
    setEnroll(null);
    setCode("");
    setError(null);
  }

  async function confirmEnroll(e: FormEvent) {
    e.preventDefault();
    if (!enroll) return;
    setSubmitting(true);
    setError(null);

    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: enroll.factorId,
    });
    if (challengeError || !challenge) {
      setError(challengeError?.message ?? "Erro ao verificar o código.");
      setSubmitting(false);
      return;
    }

    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: enroll.factorId,
      challengeId: challenge.id,
      code: code.trim(),
    });

    setSubmitting(false);

    if (verifyError) {
      setError("Código inválido. Confere se o relógio do celular está certo e tenta de novo.");
      return;
    }

    setEnroll(null);
    setCode("");
    await loadFactors();
  }

  async function disable() {
    if (!verifiedFactor) return;
    setSubmitting(true);
    await supabase.auth.mfa.unenroll({ factorId: verifiedFactor.id });
    setSubmitting(false);
    await loadFactors();
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-[var(--color-text)]">Segurança</h1>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            style={{
              background: verifiedFactor
                ? "color-mix(in srgb, var(--color-income) 15%, transparent)"
                : "color-mix(in srgb, var(--color-text-muted) 15%, transparent)",
              color: verifiedFactor ? "var(--color-income)" : "var(--color-text-muted)",
            }}
          >
            {verifiedFactor ? <ShieldCheck size={18} /> : <ShieldOff size={18} />}
          </span>
          <div>
            <p className="text-sm font-medium text-[var(--color-text)]">Verificação em duas etapas</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {loading ? "Carregando..." : verifiedFactor ? "Ativada" : "Desativada"}
            </p>
          </div>
        </div>

        {!loading && !verifiedFactor && !enroll && (
          <>
            <p className="text-sm text-[var(--color-text-muted)]">
              Depois de digitar a senha, o app vai pedir também um código de 6 dígitos gerado por um app
              autenticador (Google Authenticator, Authy, ou o seu gerenciador de senhas). Assim, mesmo que alguém
              descubra sua senha, não entra sem o seu celular.
            </p>
            <Button onClick={startEnroll}>Ativar verificação em duas etapas</Button>
          </>
        )}

        {!loading && verifiedFactor && (
          <>
            <p className="text-sm text-[var(--color-text-muted)]">
              Seu login já pede o código do autenticador. Só desative se for trocar de celular e ainda não tiver
              configurado o novo.
            </p>
            <Button variant="danger" onClick={disable} disabled={submitting}>
              Desativar
            </Button>
          </>
        )}

        {enroll && (
          <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-3">
            <p className="text-sm text-[var(--color-text-muted)]">
              1. Abra seu app autenticador e escaneie o QR code abaixo (ou digite o código manualmente).
            </p>
            <div className="flex justify-center rounded-xl bg-white p-3">
              <img src={enroll.qrCode} alt="QR code para ativar a verificação em duas etapas" className="h-44 w-44" />
            </div>
            <p className="break-all rounded-lg bg-[var(--color-bg)] px-3 py-2 text-center text-xs text-[var(--color-text-muted)]">
              {enroll.secret}
            </p>

            <form onSubmit={confirmEnroll} className="flex flex-col gap-3">
              <div>
                <Label htmlFor="enrollCode">2. Digite o código gerado pelo app</Label>
                <Input
                  id="enrollCode"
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

              <div className="flex gap-2">
                <Button type="submit" className="flex-1" disabled={submitting || code.length !== 6}>
                  Confirmar
                </Button>
                <Button type="button" variant="secondary" className="flex-1" onClick={cancelEnroll}>
                  Cancelar
                </Button>
              </div>
            </form>
          </div>
        )}
      </Card>
    </div>
  );
}
