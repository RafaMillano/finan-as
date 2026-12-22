import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useFamily } from "@/contexts/FamilyContext";
import { supabase } from "@/lib/supabase";
import type { Account, Category, Transaction } from "@/types/database";

interface FinanceDataContextValue {
  loading: boolean;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  balances: Map<string, number>;
  totalBalance: number;
  refresh: () => Promise<void>;
  createAccount: (
    input: Pick<Account, "name" | "type" | "visibility" | "color" | "initial_balance" | "owner_id"> & {
      invoice_due_day?: number | null;
    },
  ) => Promise<{ error: string | null }>;
  deleteAccount: (id: string) => Promise<{ error: string | null }>;
  createTransaction: (
    input: Pick<Transaction, "account_id" | "category_id" | "kind" | "amount" | "description" | "occurred_on" | "member_id">,
  ) => Promise<{ error: string | null }>;
  updateTransaction: (
    id: string,
    input: Pick<Transaction, "account_id" | "category_id" | "kind" | "amount" | "description" | "occurred_on">,
  ) => Promise<{ error: string | null }>;
  deleteTransaction: (id: string) => Promise<{ error: string | null }>;
  createCategory: (
    input: Pick<Category, "name" | "kind" | "color">,
  ) => Promise<{ error: string | null; category?: Category }>;
  updateCategory: (id: string, input: Pick<Category, "name" | "color">) => Promise<{ error: string | null }>;
  deleteCategory: (id: string) => Promise<{ error: string | null }>;
}

const FinanceDataContext = createContext<FinanceDataContextValue | null>(null);

export function FinanceDataProvider({ children }: { children: ReactNode }) {
  const { family } = useFamily();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!family) {
      setAccounts([]);
      setCategories([]);
      setTransactions([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const [{ data: accountRows }, { data: categoryRows }, { data: transactionRows }] = await Promise.all([
      supabase.from("accounts").select("*").order("created_at", { ascending: true }),
      supabase.from("categories").select("*").order("name", { ascending: true }),
      supabase.from("transactions").select("*").order("occurred_on", { ascending: false }),
    ]);

    setAccounts(accountRows ?? []);
    setCategories(categoryRows ?? []);
    setTransactions(transactionRows ?? []);
    setLoading(false);
  }, [family]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const balances = useMemo(() => {
    const byAccount = new Map<string, number>();
    for (const account of accounts) byAccount.set(account.id, account.initial_balance);
    for (const tx of transactions) {
      if (!tx.account_id) continue;
      const current = byAccount.get(tx.account_id) ?? 0;
      byAccount.set(tx.account_id, current + (tx.kind === "income" ? tx.amount : -tx.amount));
    }
    return byAccount;
  }, [accounts, transactions]);

  const totalBalance = useMemo(
    () => accounts.reduce((sum, account) => sum + (balances.get(account.id) ?? 0), 0),
    [accounts, balances],
  );

  async function createAccount(input: Pick<Account, "name" | "type" | "visibility" | "color" | "initial_balance" | "owner_id">) {
    if (!family) return { error: "Sem família ativa" };
    const { error } = await supabase.from("accounts").insert({ ...input, family_id: family.id });
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function deleteAccount(id: string) {
    const { error } = await supabase.from("accounts").delete().eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function createTransaction(
    input: Pick<Transaction, "account_id" | "category_id" | "kind" | "amount" | "description" | "occurred_on" | "member_id">,
  ) {
    if (!family) return { error: "Sem família ativa" };
    const { error } = await supabase.from("transactions").insert({ ...input, family_id: family.id });
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function updateTransaction(
    id: string,
    input: Pick<Transaction, "account_id" | "category_id" | "kind" | "amount" | "description" | "occurred_on">,
  ) {
    const { error } = await supabase.from("transactions").update(input).eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function deleteTransaction(id: string) {
    const { error } = await supabase.from("transactions").delete().eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function createCategory(input: Pick<Category, "name" | "kind" | "color">) {
    if (!family) return { error: "Sem família ativa" };
    const { data, error } = await supabase
      .from("categories")
      .insert({ ...input, family_id: family.id })
      .select("*")
      .single();
    if (error) return { error: error.message };
    await refresh();
    return { error: null, category: data ?? undefined };
  }

  async function updateCategory(id: string, input: Pick<Category, "name" | "color">) {
    const { error } = await supabase.from("categories").update(input).eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function deleteCategory(id: string) {
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  return (
    <FinanceDataContext.Provider
      value={{
        loading,
        accounts,
        categories,
        transactions,
        balances,
        totalBalance,
        refresh,
        createAccount,
        deleteAccount,
        createTransaction,
        updateTransaction,
        deleteTransaction,
        createCategory,
        updateCategory,
        deleteCategory,
      }}
    >
      {children}
    </FinanceDataContext.Provider>
  );
}

export function useFinanceData() {
  const ctx = useContext(FinanceDataContext);
  if (!ctx) throw new Error("useFinanceData deve ser usado dentro de <FinanceDataProvider>");
  return ctx;
}
