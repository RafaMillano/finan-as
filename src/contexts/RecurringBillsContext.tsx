import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useFamily } from "@/contexts/FamilyContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { supabase } from "@/lib/supabase";
import type { BillPayment, RecurringBill } from "@/types/database";

interface RecurringBillsContextValue {
  loading: boolean;
  bills: RecurringBill[];
  payments: BillPayment[];
  refresh: () => Promise<void>;
  createBill: (
    input: Pick<
      RecurringBill,
      "name" | "kind" | "account_id" | "category_id" | "estimated_amount" | "due_day" | "start_year" | "start_month" | "interval_months"
    > & {
      total_installments?: number | null;
    },
  ) => Promise<{ error: string | null; bill?: RecurringBill }>;
  updateBill: (
    id: string,
    input: Pick<
      RecurringBill,
      "name" | "kind" | "account_id" | "category_id" | "estimated_amount" | "due_day" | "start_year" | "start_month" | "interval_months"
    > & {
      total_installments?: number | null;
    },
  ) => Promise<{ error: string | null }>;
  deactivateBill: (id: string) => Promise<{ error: string | null }>;
  markPaid: (
    bill: RecurringBill,
    input: { year: number; month: number; amount: number; account_id: string | null; paid_on: string },
  ) => Promise<{ error: string | null }>;
  undoPayment: (payment: BillPayment) => Promise<{ error: string | null }>;
}

const RecurringBillsContext = createContext<RecurringBillsContextValue | null>(null);

export function RecurringBillsProvider({ children }: { children: ReactNode }) {
  const { family, member } = useFamily();
  const { refresh: refreshFinanceData } = useFinanceData();
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!family) {
      setBills([]);
      setPayments([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const [{ data: billRows }, { data: paymentRows }] = await Promise.all([
      supabase.from("recurring_bills").select("*").eq("active", true).order("due_day", { ascending: true }),
      supabase.from("bill_payments").select("*"),
    ]);

    setBills(billRows ?? []);
    setPayments(paymentRows ?? []);
    setLoading(false);
  }, [family]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function createBill(
    input: Pick<
      RecurringBill,
      "name" | "kind" | "account_id" | "category_id" | "estimated_amount" | "due_day" | "start_year" | "start_month" | "interval_months"
    > & {
      total_installments?: number | null;
    },
  ) {
    if (!family || !member) return { error: "Sem família ativa" };
    const { data, error } = await supabase
      .from("recurring_bills")
      .insert({ ...input, family_id: family.id, created_by: member.id })
      .select("*")
      .single();
    if (error) return { error: error.message };
    await refresh();
    return { error: null, bill: data ?? undefined };
  }

  async function updateBill(
    id: string,
    input: Pick<
      RecurringBill,
      "name" | "kind" | "account_id" | "category_id" | "estimated_amount" | "due_day" | "start_year" | "start_month" | "interval_months"
    > & {
      total_installments?: number | null;
    },
  ) {
    const { error } = await supabase.from("recurring_bills").update(input).eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function deactivateBill(id: string) {
    const { error } = await supabase.from("recurring_bills").update({ active: false }).eq("id", id);
    if (error) return { error: error.message };
    await refresh();
    return { error: null };
  }

  async function markPaid(
    bill: RecurringBill,
    input: { year: number; month: number; amount: number; account_id: string | null; paid_on: string },
  ) {
    if (!family || !member) return { error: "Sem família ativa" };

    const { data: transaction, error: txError } = await supabase
      .from("transactions")
      .insert({
        family_id: family.id,
        account_id: input.account_id,
        category_id: bill.category_id,
        member_id: member.id,
        kind: bill.kind,
        amount: input.amount,
        description: bill.name,
        occurred_on: input.paid_on,
      })
      .select("id")
      .single();

    if (txError || !transaction) return { error: txError?.message ?? "Erro ao lançar a transação" };

    const { error: paymentError } = await supabase.from("bill_payments").insert({
      recurring_bill_id: bill.id,
      family_id: family.id,
      year: input.year,
      month: input.month,
      amount: input.amount,
      paid_on: input.paid_on,
      transaction_id: transaction.id,
    });

    if (paymentError) {
      await supabase.from("transactions").delete().eq("id", transaction.id);
      return { error: paymentError.message };
    }

    await Promise.all([refresh(), refreshFinanceData()]);
    return { error: null };
  }

  async function undoPayment(payment: BillPayment) {
    const { error } = await supabase.from("bill_payments").delete().eq("id", payment.id);
    if (error) return { error: error.message };
    await supabase.from("transactions").delete().eq("id", payment.transaction_id);
    await Promise.all([refresh(), refreshFinanceData()]);
    return { error: null };
  }

  return (
    <RecurringBillsContext.Provider
      value={{ loading, bills, payments, refresh, createBill, updateBill, deactivateBill, markPaid, undoPayment }}
    >
      {children}
    </RecurringBillsContext.Provider>
  );
}

export function useRecurringBills() {
  const ctx = useContext(RecurringBillsContext);
  if (!ctx) throw new Error("useRecurringBills deve ser usado dentro de <RecurringBillsProvider>");
  return ctx;
}
