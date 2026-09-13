import { CreditCard, Landmark, PiggyBank, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import type { AccountType } from "@/types/database";

export const ACCOUNT_TYPE_ICONS: Record<AccountType, LucideIcon> = {
  carteira: Wallet,
  conta_corrente: Landmark,
  poupanca: PiggyBank,
  cartao_credito: CreditCard,
  investimento: TrendingUp,
};
