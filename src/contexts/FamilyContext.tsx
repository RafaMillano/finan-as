import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import type { Family, FamilyMember } from "@/types/database";

interface FamilyContextValue {
  loading: boolean;
  family: Family | null;
  member: FamilyMember | null;
  members: FamilyMember[];
  createFamily: (name: string, displayName: string) => Promise<{ error: string | null }>;
  joinFamily: (inviteCode: string, displayName: string) => Promise<{ error: string | null }>;
  refresh: () => Promise<void>;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [family, setFamily] = useState<Family | null>(null);
  const [member, setMember] = useState<FamilyMember | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);

  const refresh = useCallback(async () => {
    if (!user) {
      setFamily(null);
      setMember(null);
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data: myMembership } = await supabase
      .from("family_members")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!myMembership) {
      setFamily(null);
      setMember(null);
      setMembers([]);
      setLoading(false);
      return;
    }

    const [{ data: familyRow }, { data: memberRows }] = await Promise.all([
      supabase.from("families").select("*").eq("id", myMembership.family_id).single(),
      supabase
        .from("family_members")
        .select("*")
        .eq("family_id", myMembership.family_id)
        .order("created_at", { ascending: true }),
    ]);

    setFamily(familyRow ?? null);
    setMember(myMembership);
    setMembers(memberRows ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function createFamily(name: string, displayName: string) {
    const { error } = await supabase.rpc("create_family", { p_name: name, p_display_name: displayName });
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function joinFamily(inviteCode: string, displayName: string) {
    const { error } = await supabase.rpc("join_family", {
      p_invite_code: inviteCode.trim(),
      p_display_name: displayName,
    });
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  return (
    <FamilyContext.Provider value={{ loading, family, member, members, createFamily, joinFamily, refresh }}>
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily() {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error("useFamily deve ser usado dentro de <FamilyProvider>");
  return ctx;
}
