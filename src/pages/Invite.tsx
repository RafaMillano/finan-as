import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useFamily } from "@/contexts/FamilyContext";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export function Invite() {
  const { family, members } = useFamily();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!family) return;
    await navigator.clipboard.writeText(family.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-[var(--color-text)]">Convidar para a família</h1>

      <Card className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="text-sm text-[var(--color-text-muted)]">
          Compartilhe este código com quem você quer convidar para "{family?.name}". A pessoa cria a conta dela e
          entra pela aba "Entrar com código" na tela inicial.
        </p>
        <p className="font-display tabular-nums rounded-xl bg-[var(--color-bg)] px-6 py-3 text-3xl font-bold tracking-widest text-[var(--color-text)]">
          {family?.invite_code}
        </p>
        <Button onClick={handleCopy} variant="secondary">
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "Copiado!" : "Copiar código"}
        </Button>
      </Card>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-text)]">Quem já está na família</h2>
        <div className="flex flex-col gap-2">
          {members.map((m) => (
            <Card key={m.id} className="flex items-center justify-between py-3">
              <p className="text-sm text-[var(--color-text)]">{m.display_name}</p>
              <p className="text-xs text-[var(--color-text-muted)]">{m.role === "owner" ? "Dono" : "Membro"}</p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
