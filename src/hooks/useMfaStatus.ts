import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type MfaStatus = "checking" | "ok" | "needs-challenge";

export function useMfaStatus() {
  const [status, setStatus] = useState<MfaStatus>("checking");

  const check = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) {
      setStatus("ok");
      return;
    }
    setStatus(data.currentLevel === "aal1" && data.nextLevel === "aal2" ? "needs-challenge" : "ok");
  }, []);

  useEffect(() => {
    check();
    // Reavalia a cada troca de sessão (login, logout, troca de usuário) — sem
    // isso, o resultado do check inicial (antes do login) nunca atualizaria.
    const { data: subscription } = supabase.auth.onAuthStateChange(() => {
      check();
    });
    return () => subscription.subscription.unsubscribe();
  }, [check]);

  return { status, recheck: check };
}
