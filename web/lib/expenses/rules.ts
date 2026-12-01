import type { ExpRule } from "@/lib/schemas";

export type RuleTarget = {
  account_id: string;
  direction: "expense" | "income";
  amount: number;
  description: string;
  counterparty: string | null;
};

export type RuleHit = {
  rule_id: string;
  category_id: string | null;
  is_internal_transfer: boolean;
};

const has = (hay: string | null | undefined, needle: string | null | undefined) =>
  !needle ? true : (hay ?? "").toLowerCase().includes(needle.toLowerCase());

export function ruleMatches(rule: ExpRule, tx: RuleTarget): boolean {
  if (rule.is_active === false) return false;
  if (rule.account_id && rule.account_id !== tx.account_id) return false;
  if (rule.direction && rule.direction !== tx.direction) return false;
  if (rule.amount_min != null && tx.amount < rule.amount_min) return false;
  if (rule.amount_max != null && tx.amount > rule.amount_max) return false;
  if (!has(tx.description, rule.description_contains) && !(rule.description_contains && has(tx.counterparty, rule.description_contains))) return false;
  if (rule.counterparty_contains && !has(tx.counterparty, rule.counterparty_contains)) return false;
  return true;
}

/** First match by priority wins; rules must already be sorted. */
export function applyRules(rules: ExpRule[], tx: RuleTarget): RuleHit | null {
  for (const rule of rules) {
    if (ruleMatches(rule, tx)) {
      return {
        rule_id: rule.id,
        category_id: rule.category_id ?? null,
        is_internal_transfer: rule.mark_internal === true,
      };
    }
  }
  return null;
}

export function sortRules(rules: ExpRule[]): ExpRule[] {
  return [...rules].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.id.localeCompare(b.id));
}
