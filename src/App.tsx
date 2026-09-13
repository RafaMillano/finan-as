import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Layout } from "@/components/Layout";
import { Login } from "@/pages/Login";
import { Onboarding } from "@/pages/Onboarding";
import { Dashboard } from "@/pages/Dashboard";
import { Accounts } from "@/pages/Accounts";
import { Transactions } from "@/pages/Transactions";
import { Assistant } from "@/pages/Assistant";
import { RecurringBills } from "@/pages/RecurringBills";
import { Invite } from "@/pages/Invite";

function FullPageMessage({ text }: { text: string }) {
  return (
    <div className="flex min-h-full items-center justify-center px-4">
      <p className="text-sm text-[var(--color-text-muted)]">{text}</p>
    </div>
  );
}

export default function App() {
  const { user, loading: authLoading } = useAuth();
  const { family, loading: familyLoading } = useFamily();

  if (authLoading) return <FullPageMessage text="Carregando..." />;

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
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
        <Route path="convidar" element={<Invite />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
