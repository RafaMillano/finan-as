import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useFamily } from "@/contexts/FamilyContext";
import { supabase } from "@/lib/supabase";
import type { Goal, GoalContribution } from "@/types/database";

interface GoalsContextValue {
  loading: boolean;
  goals: Goal[];
  contributions: GoalContribution[];
  savedByGoal: Map<string, number>;
  refresh: () => Promise<void>;
  createGoal: (input: Pick<Goal, "name" | "color" | "target_amount">) => Promise<{ error: string | null }>;
  archiveGoal: (id: string) => Promise<{ error: string | null }>;
  contribute: (
    goalId: string,
    input: Pick<GoalContribution, "kind" | "amount" | "occurred_on">,
  ) => Promise<{ error: string | null }>;
}

const GoalsContext = createContext<GoalsContextValue | null>(null);

export function GoalsProvider({ children }: { children: ReactNode }) {
  const { family, member } = useFamily();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [contributions, setContributions] = useState<GoalContribution[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!family) {
      setGoals([]);
      setContributions([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const [{ data: goalRows }, { data: contributionRows }] = await Promise.all([
      supabase.from("goals").select("*").eq("archived", false).order("created_at", { ascending: true }),
      supabase.from("goal_contributions").select("*"),
    ]);

    setGoals(goalRows ?? []);
    setContributions(contributionRows ?? []);
    setLoading(false);
  }, [family]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const savedByGoal = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of contributions) {
      const current = map.get(c.goal_id) ?? 0;
      map.set(c.goal_id, current + (c.kind === "deposito" ? c.amount : -c.amount));
    }
    return map;
  }, [contributions]);

  async function createGoal(input: Pick<Goal, "name" | "color" | "target_amount">) {
    if (!family || !member) return { error: "Sem família ativa" };
    const { error } = await supabase.from("goals").insert({ ...input, family_id: family.id, created_by: member.id });
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function archiveGoal(id: string) {
    const { error } = await supabase.from("goals").update({ archived: true }).eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function contribute(goalId: string, input: Pick<GoalContribution, "kind" | "amount" | "occurred_on">) {
    if (!family || !member) return { error: "Sem família ativa" };
    const { error } = await supabase
      .from("goal_contributions")
      .insert({ ...input, goal_id: goalId, family_id: family.id, member_id: member.id });
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  return (
    <GoalsContext.Provider value={{ loading, goals, contributions, savedByGoal, refresh, createGoal, archiveGoal, contribute }}>
      {children}
    </GoalsContext.Provider>
  );
}

export function useGoals() {
  const ctx = useContext(GoalsContext);
  if (!ctx) throw new Error("useGoals deve ser usado dentro de <GoalsProvider>");
  return ctx;
}
