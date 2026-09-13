import { useState, type FormEvent } from "react";
import { useFamily } from "@/contexts/FamilyContext";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { Card } from "@/components/ui/Card";

export function Onboarding() {
  const { createFamily, joinFamily } = useFamily();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [familyName, setFamilyName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const result =
      mode === "create" ? await createFamily(familyName, displayName) : await joinFamily(inviteCode, displayName);

    setSubmitting(false);
    if (result.error) setError(result.error);
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex rounded-xl border border-[var(--color-border)] p-1 text-sm">
          <button
            className={`flex-1 rounded-lg py-2 font-medium transition ${mode === "create" ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
            onClick={() => setMode("create")}
            type="button"
          >
            Criar família
          </button>
          <button
            className={`flex-1 rounded-lg py-2 font-medium transition ${mode === "join" ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
            onClick={() => setMode("join")}
            type="button"
          >
            Entrar com código
          </button>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <Label htmlFor="displayName">Seu nome</Label>
              <Input
                id="displayName"
                required
                placeholder="Ex: Rafa"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            {mode === "create" ? (
              <div>
                <Label htmlFor="familyName">Nome da família</Label>
                <Input
                  id="familyName"
                  required
                  placeholder="Ex: Família Millano"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                />
              </div>
            ) : (
              <div>
                <Label htmlFor="inviteCode">Código de convite</Label>
                <Input
                  id="inviteCode"
                  required
                  placeholder="Ex: a1b2c3d4"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                />
              </div>
            )}

            {error && <p className="text-sm text-[var(--color-expense)]">{error}</p>}

            <Button type="submit" disabled={submitting}>
              {mode === "create" ? "Criar família" : "Entrar"}
            </Button>
          </form>
        </Card>

        <p className="mt-4 text-center text-xs text-[var(--color-text-muted)]">
          {mode === "create"
            ? "Depois de criar, você recebe um código de convite para compartilhar."
            : "Peça o código de convite para quem já criou a família."}
        </p>
      </div>
    </div>
  );
}
