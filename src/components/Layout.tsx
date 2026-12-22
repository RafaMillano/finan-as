import { BarChart3, CalendarClock, LayoutGrid, ListTree, Moon, Shield, Sparkles, Sun, UserPlus, Wallet, LogOut } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { useTheme } from "@/hooks/useTheme";
import { LogoMark } from "@/components/Logo";
import { cn } from "@/lib/cn";

const navItems = [
  { to: "/", label: "Painel", icon: LayoutGrid, end: true },
  { to: "/lancamentos", label: "Lançamentos", icon: ListTree, end: false },
  { to: "/fixas", label: "Fixas", icon: CalendarClock, end: false },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3, end: false },
  { to: "/assistente", label: "IA", icon: Sparkles, end: false },
  { to: "/contas", label: "Contas", icon: Wallet, end: false },
];

export function Layout() {
  const { signOut } = useAuth();
  const { family, member } = useFamily();
  const { theme, toggle: toggleTheme } = useTheme();

  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col">
      <header className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <LogoMark size={30} />
          <div>
            <p className="text-sm font-semibold text-[var(--color-text)]">{family?.name}</p>
            <p className="text-xs text-[var(--color-text-muted)]">Olá, {member?.display_name}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <NavLink
            to="/convidar"
            aria-label="Convidar"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10"
          >
            <UserPlus size={17} />
          </NavLink>
          <NavLink
            to="/seguranca"
            aria-label="Segurança"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10"
          >
            <Shield size={17} />
          </NavLink>
          <button
            onClick={signOut}
            aria-label="Sair"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4 pb-24">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 left-1/2 flex w-full max-w-lg -translate-x-1/2 gap-1 border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 px-2 py-2 backdrop-blur">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition-colors",
                isActive
                  ? "bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                  : "text-[var(--color-text-muted)]",
              )
            }
          >
            <Icon size={19} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
