import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { useMfaStatus } from "@/hooks/useMfaStatus";
import { useTheme } from "@/hooks/useTheme";
import { MfaChallengeScreen } from "@/components/MfaChallengeScreen";
import { Layout } from "@/components/Layout";
import { Login } from "@/pages/Login";
import { Onboarding } from "@/pages/Onboarding";
import { Dashboard } from "@/pages/Dashboard";
import { Accounts } from "@/pages/Accounts";
import { Transactions } from "@/pages/Transactions";
import { Assistant } from "@/pages/Assistant";
import { RecurringBills } from "@/pages/RecurringBills";
import { Categories } from "@/pages/Categories";
import { Reports } from "@/pages/Reports";
import { Goals } from "@/pages/Goals";
import { Invite } from "@/pages/Invite";
import { Security } from "@/pages/Security";

function FullPageMessage({ text }: { text: string }) {
  return (
    <div className="flex min-h-full items-center justify-center px-4">
      <p className="text-sm text-[var(--color-text-muted)]">{text}</p>
    </div>
  );
}

export default function App() {
  const { user, loading: authLoading } = useAuth();
  const { family, loading: familyLoading, refresh: refreshFamily } = useFamily();
  const { status: mfaStatus, recheck: recheckMfa } = useMfaStatus();
  useTheme(); // aplica o tema (claro/escuro/salvo) mesmo antes do login

  if (authLoading) return <FullPageMessage text="Carregando..." />;

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  if (mfaStatus === "checking") return <FullPageMessage text="Carregando..." />;

  if (mfaStatus === "needs-challenge") {
    return (
      <MfaChallengeScreen
        onVerified={() => {
          // A família/contas ficaram bloqueadas pelo RLS enquanto a sessão não
          // tinha o código confirmado — busca de novo agora que já tem.
          recheckMfa();
          refreshFamily();
        }}
      />
    );
  }

  if (familyLoading) return <FullPageMessage text="Carregando..." />;

  if (!family) {
    return (
      <Routes>
        <Route path="*" element={<Onboarding />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="assistente" element={<Assistant />} />
        <Route path="contas" element={<Accounts />} />
        <Route path="fixas" element={<RecurringBills />} />
        <Route path="lancamentos" element={<Transactions />} />
        <Route path="categorias" element={<Categories />} />
        <Route path="relatorios" element={<Reports />} />
        <Route path="caixinhas" element={<Goals />} />
        <Route path="convidar" element={<Invite />} />
        <Route path="seguranca" element={<Security />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
