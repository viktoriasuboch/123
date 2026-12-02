import type { ExpCategory, ExpTransaction, FxRate } from "@/lib/schemas";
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

/** Category flags inherited from the parent: excluded from expenses, share of a statement amount. */
function categoryFlags(categories: ExpCategory[]) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const out = new Map<string, { excluded: boolean; share: number | null }>();
  for (const c of categories) {
    const p = c.parent_id ? byId.get(c.parent_id) : undefined;
    out.set(c.id, {
      excluded: c.excluded_from_expenses === true || p?.excluded_from_expenses === true,
      share: c.statement_share ?? p?.statement_share ?? null,
    });
  }
  return out;
}

/** An income with a category is a refund: it reduces that category's expense. */
export const isRefund = (tx: ExpTransaction, categoryId: string | null) => tx.direction === "income" && categoryId !== null;

/** Sign of a portion in expense totals: +1 expense, −1 refund, 0 plain income. */
export const expenseSign = (p: Portion) => (p.tx.direction === "expense" ? 1 : isRefund(p.tx, p.category_id) ? -1 : 0);

/**
 * Explode transactions into month portions: amortisation spreads a payment
 * over months. Internal transfers and transactions of excluded categories are
 * dropped; a category's statement share scales imported amounts. Incomes keep
 * their category — with one they are refunds of that category, without one
 * they are revenue.
 */
export function expandPortions(txs: ExpTransaction[], mode: Mode, categories: ExpCategory[] = []): Portion[] {
  const flags = categoryFlags(categories);
  const out: Portion[] = [];
  for (const tx of txs) {
    if (tx.is_internal_transfer) continue;
    const category_id = tx.category_id ?? null;
    const f = category_id ? flags.get(category_id) : undefined;
    if (f?.excluded) continue;
    const k = f?.share != null && tx.source === "import" ? f.share : 1;
    for (const m of monthlyPortions(tx, mode)) {
      out.push({ tx, month: m.month, amount: k === 1 ? m.amount : round2(m.amount * k), category_id });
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
    const sign = expenseSign(p);
    if (sign === 0) continue;
    if (!monthSet.has(p.month)) continue;
    const payMonth = monthKeyOf(p.tx.tx_date);
    const rate = usdRate(fx, p.tx.currency, payMonth);
    if (rate === null) {
      missingFx.add(`${p.tx.currency} ${payMonth}`);
      skipped++;
      continue;
    }
    const usd = sign * p.amount * rate;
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
    if (p.tx.direction !== "income" || isRefund(p.tx, p.category_id) || !monthSet.has(p.month)) continue;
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
    const sign = expenseSign(p);
    if (sign === 0 || !monthSet.has(p.month)) continue;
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
    out.push({ tx: p.tx, month: p.month, amount: p.amount, usd: rate === null ? null : sign * p.amount * rate, category_id: p.category_id });
  }
  return out.sort((a, b) => (b.tx.tx_date < a.tx.tx_date ? -1 : b.tx.tx_date > a.tx.tx_date ? 1 : 0));
}
