import type { ExpCategory } from "@/lib/schemas";

export type CategoryOption = {
  id: string;
  label: string;
  parent_id: string | null;
  is_payroll: boolean;
  default_amortize_months: number | null;
};

/** Flat, ordered "Parent › Child" options for selects. */
export function categoryOptions(categories: ExpCategory[], includeInactive = false): CategoryOption[] {
  const active = categories.filter((c) => includeInactive || c.is_active !== false);
  const parents = active.filter((c) => !c.parent_id);
  const out: CategoryOption[] = [];
  for (const p of parents) {
    const pAm = p.default_amortize_months ?? null;
    out.push({ id: p.id, label: p.name, parent_id: null, is_payroll: p.is_payroll === true, default_amortize_months: pAm });
    for (const c of active.filter((x) => x.parent_id === p.id)) {
      out.push({
        id: c.id,
        label: `${p.name} › ${c.name}`,
        parent_id: p.id,
        is_payroll: c.is_payroll === true || p.is_payroll === true,
        default_amortize_months: c.default_amortize_months ?? pAm,
      });
    }
  }
  return out;
}

export function categoryLabelMap(categories: ExpCategory[]): Map<string, string> {
  return new Map(categoryOptions(categories, true).map((o) => [o.id, o.label]));
}
