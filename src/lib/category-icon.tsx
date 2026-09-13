import {
  Banknote,
  Car,
  Gamepad2,
  HeartPulse,
  Home,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Utensils,
  type LucideIcon,
} from "lucide-react";

const KEYWORD_ICONS: Array<{ keywords: string[]; icon: LucideIcon }> = [
  { keywords: ["salário", "salario"], icon: Banknote },
  { keywords: ["outras receitas", "receita"], icon: TrendingUp },
  { keywords: ["moradia", "aluguel", "casa"], icon: Home },
  { keywords: ["alimenta", "mercado", "supermercado"], icon: ShoppingCart },
  { keywords: ["transporte", "combust", "uber", "carro"], icon: Car },
  { keywords: ["saúde", "saude", "farmácia", "farmacia"], icon: HeartPulse },
  { keywords: ["lazer", "diversão", "diversao"], icon: Gamepad2 },
  { keywords: ["restaurante", "padaria", "lanche"], icon: Utensils },
];

export function getCategoryIcon(categoryName: string | undefined): LucideIcon {
  if (!categoryName) return Sparkles;
  const normalized = categoryName.toLowerCase();
  const match = KEYWORD_ICONS.find(({ keywords }) => keywords.some((k) => normalized.includes(k)));
  return match?.icon ?? Sparkles;
}
