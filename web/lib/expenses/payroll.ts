import type { ExpAccount, ExpCategory, LegalEntityValue } from "@/lib/schemas";

export const PAYROLL_KINDS = [
  { key: "salary", label: "Зарплата (гросс)", category: "Зарплата" },
  { key: "bonus", label: "Бонусы", category: "Бонусы" },
  { key: "social", label: "Соц. пакет", category: "Соц. пакет" },
] as const;
export type PayrollKind = (typeof PAYROLL_KINDS)[number]["key"];

export const PAYROLL_ENTITY_SUFFIX: Record<LegalEntityValue, string> = {
  interexy_us: "USA",
  interexy_pl: "Poland",
  interexy_uae: "UAE",
  interexy_by: "BY",
};

export const payrollAccountName = (entity: LegalEntityValue) => `ФОТ вручную · ${PAYROLL_ENTITY_SUFFIX[entity]}`;
export const payrollDedupHash = (month: string, kind: PayrollKind) => `payroll:${month}:${kind}`;

/** Manual payroll subcategories (Зарплата / Бонусы / Соц. пакет) under the `is_payroll` category. */
export function payrollCategoryIds(categories: ExpCategory[]): Map<PayrollKind, string> {
  const top = categories.find((c) => !c.parent_id && c.is_payroll);
  const out = new Map<PayrollKind, string>();
  if (!top) return out;
  for (const k of PAYROLL_KINDS) {
    const c = categories.find((x) => x.parent_id === top.id && x.name === k.category);
    if (c) out.set(k.key, c.id);
  }
  return out;
}

/** Categories (with children) whose transactions never count as expenses. */
export function excludedCategoryIds(categories: ExpCategory[]): Set<string> {
  const top = new Set(categories.filter((c) => c.excluded_from_expenses).map((c) => c.id));
  return new Set(categories.filter((c) => top.has(c.id) || (c.parent_id && top.has(c.parent_id))).map((c) => c.id));
}

export function payrollAccounts(accounts: ExpAccount[]): Map<LegalEntityValue, ExpAccount> {
  const out = new Map<LegalEntityValue, ExpAccount>();
  for (const a of accounts) {
    if (a.legal_entity && a.name === payrollAccountName(a.legal_entity)) out.set(a.legal_entity, a);
  }
  return out;
}
