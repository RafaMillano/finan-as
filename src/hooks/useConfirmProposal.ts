import { useFamily } from "@/contexts/FamilyContext";
import { useAssistant } from "@/contexts/AssistantContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import type { ProposedTransaction } from "@/types/assistant";

export function useConfirmProposal() {
  const { member } = useFamily();
  const { createTransaction } = useFinanceData();
  const { markProposal } = useAssistant();

  return async function confirm(id: string, proposal: ProposedTransaction) {
    if (!member || !proposal.account_id) return;
    await createTransaction({
      account_id: proposal.account_id,
      category_id: proposal.category_id,
      kind: proposal.kind,
      amount: proposal.amount,
      description: proposal.description,
      occurred_on: proposal.occurred_on,
      member_id: member.id,
    });
    markProposal(id, "confirmed");
  };
}
