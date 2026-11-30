import type { ExpCategory, ExpForecastOverride, ExpStaff } from "@/lib/schemas";
import type { FxTable } from "./analytics";
import { addMonths, type MonthKey } from "./months";

/** USD per unit for `month`, else the latest known month before it (future months). */
export function usdRateOrLatest(fx: FxTable, currency: string, month: MonthKey): number | null {
  if (currency === "USD" || currency === "USDT") return fx.get(`${currency}|${month}`) ?? 1;
  let best: { month: string; rate: number } | null = null;
  for (const [key, rate] of fx) {
    const [cur, m] = key.split("|");
    if (cur !== currency || m > month) continue;
    if (!best || m > best.month) best = { month: m, rate };
  }
  return best?.rate ?? null;
}

function daysInMonth(month: MonthKey): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Fraction of `month` a person is employed, by calendar days (0..1). */
export function employedFraction(person: Pick<ExpStaff, "start_date" | "end_date">, month: MonthKey): number {
  const dim = daysInMonth(month);
  const first = `${month}-01`;
  const last = `${month}-${String(dim).padStart(2, "0")}`;
  const start = person.start_date > first ? person.start_date : first;
  const end = person.end_date && person.end_date < last ? person.end_date : last;
  if (start > end) return 0;
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  return Math.max(0, Math.min(1, days / dim));
}

export type PayrollLine = { person: ExpStaff; fraction: number; amount: number; usd: number | null };

/** Payroll for one month: every staff row active that month, pro-rata by days, in USD by the month's rate (or latest known). */
export function payrollForMonth(staff: ExpStaff[], month: MonthKey, fx: FxTable): { lines: PayrollLine[]; usd: number; missingFx: string[] } {
  const lines: PayrollLine[] = [];
  let usd = 0;
  const missing = new Set<string>();
  for (const person of staff) {
    const fraction = employedFraction(person, month);
    if (fraction <= 0) continue;
    const amount = Math.round(person.gross_monthly * fraction * 100) / 100;
    const rate = usdRateOrLatest(fx, person.currency, month);
    const value = rate === null ? null : amount * rate;
    if (value === null) missing.add(person.currency);
    else usd += value;
    lines.push({ person, fraction, amount, usd: value });
  }
  return { lines, usd, missingFx: [...missing] };
}

export type ForecastKind = "fact" | "avg" | "staff" | "manual" | "none";
export type ForecastCell = { value: number; kind: ForecastKind; manualOver?: number | null };
export type ForecastRow = { id: string | null; label: string; isPayroll: boolean; cells: Map<MonthKey, ForecastCell>; };

export type ForecastInput = {
  categories: ExpCategory[];
  actuals: Map<string, Map<MonthKey, number>>; // top-level category id (or "" for uncategorised) → month → USD
  pastMonths: MonthKey[];   // window, ascending
  futureMonths: MonthKey[]; // horizon, ascending
  overrides: ExpForecastOverride[];
  staffUsdByMonth: Map<MonthKey, number>;
};

export const UNCAT = "";

/**
 * Rows = top-level categories (+ "Без категории" when it has actuals).
 * Past months carry facts; future months carry the window average, the
 * staff-based payroll for `is_payroll` categories, or a manual override.
 */
export function buildForecast(input: ForecastInput): { rows: ForecastRow[]; totals: Map<MonthKey, number> } {
  const tops = input.categories.filter((c) => !c.parent_id && c.is_active !== false);
  const over = new Map(input.overrides.map((o) => [`${o.category_id}|${o.month.slice(0, 7)}`, o.amount_usd]));
  const rows: ForecastRow[] = [];
  const ids = [...tops.map((c) => c.id)];
  if ((input.actuals.get(UNCAT)?.size ?? 0) > 0) ids.push(UNCAT);
  for (const id of ids) {
    const cat = tops.find((c) => c.id === id);
    const isPayroll = cat?.is_payroll === true;
    const facts = input.actuals.get(id) ?? new Map<MonthKey, number>();
    const cells = new Map<MonthKey, ForecastCell>();
    for (const m of input.pastMonths) cells.set(m, { value: facts.get(m) ?? 0, kind: facts.has(m) ? "fact" : "none" });
    const window = input.pastMonths.map((m) => facts.get(m) ?? 0);
    const withData = input.pastMonths.filter((m) => facts.has(m)).length;
    const avg = withData > 0 ? window.reduce((s, x) => s + x, 0) / withData : 0;
    for (const m of input.futureMonths) {
      const manual = id ? over.get(`${id}|${m}`) : undefined;
      if (manual !== undefined) cells.set(m, { value: manual, kind: "manual" });
      else if (isPayroll) cells.set(m, { value: input.staffUsdByMonth.get(m) ?? 0, kind: "staff" });
      else cells.set(m, { value: avg, kind: "avg" });
    }
    rows.push({ id: id || null, label: cat?.name ?? "Без категории", isPayroll, cells });
  }
  const totals = new Map<MonthKey, number>();
  for (const m of [...input.pastMonths, ...input.futureMonths]) {
    totals.set(m, rows.reduce((s, r) => s + (r.cells.get(m)?.value ?? 0), 0));
  }
  rows.sort((a, b) => (b.cells.get(input.futureMonths[0] ?? input.pastMonths[0])?.value ?? 0) - (a.cells.get(input.futureMonths[0] ?? input.pastMonths[0])?.value ?? 0));
  return { rows, totals };
}

/** Plan vs fact for closed months: plan = stored override (locked plan), fact = actual. */
export type PlanFactRow = { id: string | null; label: string; plan: number | null; fact: number; diff: number | null };

export function planVsFact(categories: ExpCategory[], actuals: Map<string, Map<MonthKey, number>>, overrides: ExpForecastOverride[], month: MonthKey): PlanFactRow[] {
  const tops = categories.filter((c) => !c.parent_id);
  const over = new Map(overrides.filter((o) => o.month.slice(0, 7) === month).map((o) => [o.category_id, o.amount_usd]));
  const out: PlanFactRow[] = [];
  for (const c of tops) {
    const fact = actuals.get(c.id)?.get(month) ?? 0;
    const plan = over.get(c.id) ?? null;
    if (plan === null && fact === 0) continue;
    out.push({ id: c.id, label: c.name, plan, fact, diff: plan === null ? null : fact - plan });
  }
  const uncat = actuals.get(UNCAT)?.get(month) ?? 0;
  if (uncat > 0) out.push({ id: null, label: "Без категории", plan: null, fact: uncat, diff: null });
  return out.sort((a, b) => b.fact - a.fact);
}

export function nextMonths(from: MonthKey, n: number): MonthKey[] {
  return Array.from({ length: n }, (_, i) => addMonths(from, i + 1));
}
