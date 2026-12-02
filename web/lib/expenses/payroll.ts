import type { ExpAccount, ExpCategory, LegalEntityValue } from "@/lib/schemas";

/** `shared` columns are entered once for all legal entities (owner: Фриланс одной суммой). */
export type PayrollColumn = { id: string; label: string; shared: boolean };
export type PayrollEntity = LegalEntityValue | "all";

const SHARED_COLUMNS = new Set(["Фриланс"]);

export const PAYROLL_ENTITY_SUFFIX: Record<PayrollEntity, string> = {
  interexy_us: "USA",
  interexy_pl: "Poland",
  interexy_uae: "UAE",
  interexy_by: "BY",
  all: "все юрлица",
};

export const payrollAccountName = (entity: PayrollEntity) => `ФОТ вручную · ${PAYROLL_ENTITY_SUFFIX[entity]}`;
export const payrollDedupHash = (month: string, categoryId: string) => `payroll:${month}:${categoryId}`;

export function payrollTopCategory(categories: ExpCategory[]): ExpCategory | undefined {
  return categories.find((c) => !c.parent_id && c.is_payroll);
}

/** Every active subcategory of the `is_payroll` category — one manual column each. */
export function payrollColumns(categories: ExpCategory[]): PayrollColumn[] {
  const top = payrollTopCategory(categories);
  if (!top) return [];
  return categories
    .filter((c) => c.parent_id === top.id && c.is_active !== false)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((c) => ({ id: c.id, label: c.name === "Зарплата" ? "Зарплата (гросс)" : c.name, shared: SHARED_COLUMNS.has(c.name) }));
}

/** Categories (with children) whose transactions never count as expenses. */
export function excludedCategoryIds(categories: ExpCategory[]): Set<string> {
  const top = new Set(categories.filter((c) => c.excluded_from_expenses).map((c) => c.id));
  return new Set(categories.filter((c) => top.has(c.id) || (c.parent_id && top.has(c.parent_id))).map((c) => c.id));
}

export function payrollAccounts(accounts: ExpAccount[]): Map<PayrollEntity, ExpAccount> {
  const out = new Map<PayrollEntity, ExpAccount>();
  for (const a of accounts) {
    const entity: PayrollEntity = a.legal_entity ?? "all";
    if (a.name === payrollAccountName(entity)) out.set(entity, a);
  }
  return out;
}
