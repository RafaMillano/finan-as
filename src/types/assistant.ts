import type { TransactionKind } from "@/types/database";

export interface ProposedTransaction {
  kind: TransactionKind;
  amount: number;
  account_id: string | null;
  account_name: string;
  category_id: string | null;
  category_name: string | null;
  description: string | null;
  occurred_on: string;
}

export type ProposalStatus = "pending" | "confirmed" | "cancelled";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text?: string;
  proposal?: ProposedTransaction;
  proposalStatus?: ProposalStatus;
}
