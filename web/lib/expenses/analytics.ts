import type { ExpCategory, ExpTransaction, ExpTransactionSplit, FxRate } from "@/lib/schemas";
import { addMonths, monthKeyOf, type MonthKey } from "./months";

export type Mode = "cash" | "amortized";

/** One slice of a transaction's money landing in a month under a category. */
export type Portion = {
  tx: ExpTransaction;
  month: MonthKey;
  amount: number;
  category_id: string | null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function monthlyPortions(tx: ExpTransaction, mode: Mode): Array<{ month: MonthKey; amount: number }> {
  const paidMonth = monthKeyOf(tx.tx_date);
  if (mode === "cash" || !tx.amortize_months || !tx.amortize_from) {
    return [{ month: paidMonth, amount: tx.amount }];
  }
  const n = tx.amortize_months;
  const start = monthKeyOf(tx.amortize_from);
  const base = round2(tx.amount / n);
  const out: Array<{ month: MonthKey; amount: number }> = [];
  let allocated = 0;
  for (let i = 0; i < n; i++) {
    const amount = i === n - 1 ? round2(tx.amount - allocated) : base;
    allocated = round2(allocated + amount);
    out.push({ month: addMonths(start, i), amount });
  }
  return out;
}

/**
 * Explode transactions into month × category portions: amortisation spreads
 * a payment over months, splits divide it between categories. Internal
 * transfers are excluded; incomes are kept (category null) so callers can
 * sum them separately.
 */
export function expandPortions(
  txs: ExpTransaction[],
  splits: Map<string, ExpTransactionSplit[]>,
  mode: Mode,
): Portion[] {
  const out: Portion[] = [];
  for (const tx of txs) {
    if (tx.is_internal_transfer) continue;
    const months = monthlyPortions(tx, mode);
    const txSplits = tx.direction === "expense" ? (splits.get(tx.id) ?? []) : [];
    for (const m of months) {
      if (txSplits.length >= 2) {
        let allocated = 0;
        txSplits.forEach((s, i) => {
          const amount = i === txSplits.length - 1 ? round2(m.amount - allocated) : round2(m.amount * s.share);
          allocated = round2(allocated + amount);
          out.push({ tx, month: m.month, amount, category_id: s.category_id });
        });
      } else {
        out.push({ tx, month: m.month, amount: m.amount, category_id: tx.direction === "expense" ? (tx.category_id ?? null) : null });
      }
    }
  }
  return out;
}

export type FxTable = Map<string, number>; // `${currency}|${YYYY-MM}` → USD per unit

export function fxTable(rates: FxRate[]): FxTable {
  const t: FxTable = new Map();
  for (const r of rates) t.set(`${r.currency}|${r.month.slice(0, 7)}`, r.rate_to_usd);
  return t;
}

/** USD per unit for the payment month; USD/USDT are 1 unless overridden. */
export function usdRate(fx: FxTable, currency: string, month: MonthKey): number | null {
  const hit = fx.get(`${currency}|${month}`);
  if (hit != null) return hit;
  if (currency === "USD" || currency === "USDT") return 1;
  return null;
}

export type PivotRow = {
  id: string | null;
  label: string;
  parent_id: string | null;
  cells: Map<MonthKey, number>;
  total: number;
};

export type Pivot = {
  months: MonthKey[];
  rows: PivotRow[];
  columnTotals: Map<MonthKey, number>;
  total: number;
  missingFx: Set<string>; // `${currency} ${YYYY-MM}`
  skipped: number; // portions dropped for missing fx
};

export const UNCATEGORIZED = "__uncategorized__";

/**
 * Expense portions → rows × months in USD. `level` = top-level categories
 * (children roll up into parents) or the children of `parentId`.
 */
export function buildPivot(
  portions: Portion[],
  categories: ExpCategory[],
  months: MonthKey[],
  fx: FxTable,
  level: { kind: "top" } | { kind: "children"; parentId: string },
): Pivot {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const monthSet = new Set(months);
  const rowsById = new Map<string, PivotRow>();
  const columnTotals = new Map<MonthKey, number>(months.map((m) => [m, 0]));
  const missingFx = new Set<string>();
  let skipped = 0;
  let total = 0;

  const rowFor = (id: string, label: string, parent_id: string | null) => {
    let r = rowsById.get(id);
    if (!r) {
      r = { id: id === UNCATEGORIZED ? null : id, label, parent_id, cells: new Map(), total: 0 };
      rowsById.set(id, r);
    }
    return r;
  };

  for (const p of portions) {
    if (p.tx.direction !== "expense") continue;
    if (!monthSet.has(p.month)) continue;
    const payMonth = monthKeyOf(p.tx.tx_date);
    const rate = usdRate(fx, p.tx.currency, payMonth);
    if (rate === null) {
      missingFx.add(`${p.tx.currency} ${payMonth}`);
      skipped++;
      continue;
    }
    const usd = p.amount * rate;
    const cat = p.category_id ? byId.get(p.category_id) : undefined;
    let row: PivotRow | null = null;
    if (level.kind === "top") {
      if (!cat) row = rowFor(UNCATEGORIZED, "Без категории", null);
      else {
        const top = cat.parent_id ? (byId.get(cat.parent_id) ?? cat) : cat;
        row = rowFor(top.id, top.name, null);
      }
    } else {
      if (!cat) continue;
      if (cat.id === level.parentId) row = rowFor(`${cat.id}:self`, `${cat.name} (без подкатегории)`, cat.id);
      else if (cat.parent_id === level.parentId) row = rowFor(cat.id, cat.name, cat.parent_id);
      else continue;
    }
    row.cells.set(p.month, (row.cells.get(p.month) ?? 0) + usd);
    row.total += usd;
    columnTotals.set(p.month, (columnTotals.get(p.month) ?? 0) + usd);
    total += usd;
  }

  const order = new Map(categories.map((c, i) => [c.id, (c.sort_order ?? 0) * 100000 + i]));
  const rows = [...rowsById.values()].sort((a, b) => {
    if (a.id === null) return 1;
    if (b.id === null) return -1;
    return (order.get(a.id.replace(/:self$/, "")) ?? 0) - (order.get(b.id.replace(/:self$/, "")) ?? 0) || b.total - a.total;
  });
  return { months, rows, columnTotals, total, missingFx, skipped };
}

/** Incomes by legal entity × month in USD (no category tree). */
export function buildIncomePivot(
  portions: Portion[],
  entityOf: Map<string, string>,
  entityLabel: (e: string) => string,
  months: MonthKey[],
  fx: FxTable,
): Pivot {
  const monthSet = new Set(months);
  const rowsById = new Map<string, PivotRow>();
  const columnTotals = new Map<MonthKey, number>(months.map((m) => [m, 0]));
  const missingFx = new Set<string>();
  let skipped = 0;
  let total = 0;
  for (const p of portions) {
    if (p.tx.direction !== "income" || !monthSet.has(p.month)) continue;
    const payMonth = monthKeyOf(p.tx.tx_date);
    const rate = usdRate(fx, p.tx.currency, payMonth);
    if (rate === null) {
      missingFx.add(`${p.tx.currency} ${payMonth}`);
      skipped++;
      continue;
    }
    const entity = entityOf.get(p.tx.account_id) ?? "?";
    let row = rowsById.get(entity);
    if (!row) {
      row = { id: entity, label: entityLabel(entity), parent_id: null, cells: new Map(), total: 0 };
      rowsById.set(entity, row);
    }
    const usd = p.amount * rate;
    row.cells.set(p.month, (row.cells.get(p.month) ?? 0) + usd);
    row.total += usd;
    columnTotals.set(p.month, (columnTotals.get(p.month) ?? 0) + usd);
    total += usd;
  }
  return { months, rows: [...rowsById.values()].sort((a, b) => b.total - a.total), columnTotals, total, missingFx, skipped };
}

export type DrillRow = { tx: ExpTransaction; month: MonthKey; amount: number; usd: number | null; category_id: string | null };

/** Transactions behind one cell / row / column of the expense pivot. */
export function drillRows(
  portions: Portion[],
  categories: ExpCategory[],
  fx: FxTable,
  filter: { categoryId: string | null | "all"; includeChildren: boolean; month: MonthKey | null; months: MonthKey[] },
): DrillRow[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const monthSet = new Set(filter.month ? [filter.month] : filter.months);
  const out: DrillRow[] = [];
  for (const p of portions) {
    if (p.tx.direction !== "expense" || !monthSet.has(p.month)) continue;
    if (filter.categoryId !== "all") {
      if (filter.categoryId === null) {
        if (p.category_id) continue;
      } else {
        const cat = p.category_id ? byId.get(p.category_id) : undefined;
        const matches = p.category_id === filter.categoryId || (filter.includeChildren && cat?.parent_id === filter.categoryId);
        if (!matches) continue;
      }
    }
    const rate = usdRate(fx, p.tx.currency, monthKeyOf(p.tx.tx_date));
    out.push({ tx: p.tx, month: p.month, amount: p.amount, usd: rate === null ? null : p.amount * rate, category_id: p.category_id });
  }
  return out.sort((a, b) => (b.tx.tx_date < a.tx.tx_date ? -1 : b.tx.tx_date > a.tx.tx_date ? 1 : 0));
}
