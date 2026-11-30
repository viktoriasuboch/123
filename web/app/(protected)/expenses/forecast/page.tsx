import Link from "next/link";
import { ExpensesNav } from "@/components/expenses/expenses-nav";
import { ForecastCell, LockMonthButton } from "@/components/expenses/forecast-cells";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  listExpCategories,
  listExpStaff,
  listForecastOverrides,
  listFxRates,
  listSplitsFor,
  listTransactionsForPeriod,
} from "@/lib/data/expenses";
import { buildPivot, expandPortions, fxTable } from "@/lib/expenses/analytics";
import { buildForecast, nextMonths, payrollForMonth, planVsFact, UNCAT } from "@/lib/expenses/forecast";
import { addMonths, currentMonthKey, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

type SP = Promise<{ window?: string; horizon?: string; pf?: string }>;

const WINDOWS = [3, 6, 12] as const;
const HORIZONS = [3, 6, 12] as const;

export default async function ForecastPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const window = WINDOWS.includes(Number(sp.window) as 3 | 6 | 12) ? Number(sp.window) : 3;
  const horizon = HORIZONS.includes(Number(sp.horizon) as 3 | 6 | 12) ? Number(sp.horizon) : 6;
  const now = currentMonthKey();
  const lastClosed = addMonths(now, -1);
  const pastMonths = monthsBetween(addMonths(lastClosed, -(window - 1)), lastClosed);
  const futureMonths = [now, ...nextMonths(now, horizon - 1)];
  const pfMonth = /^\d{4}-\d{2}$/.test(sp.pf ?? "") ? (sp.pf as string) : lastClosed;

  const [categories, staff, rates, overrides] = await Promise.all([
    listExpCategories(),
    listExpStaff(),
    listFxRates(addMonths(pastMonths[0], -24), futureMonths[futureMonths.length - 1]),
    listForecastOverrides(addMonths(pastMonths[0], -12), futureMonths[futureMonths.length - 1]),
  ]);
  const fx = fxTable(rates);
  const actualMonths = monthsBetween(addMonths(pastMonths[0], -12), lastClosed);
  const txs = await listTransactionsForPeriod(actualMonths[0], lastClosed, null);
  const splits = await listSplitsFor(txs.map((t) => t.id));
  const portions = expandPortions(txs, splits, "amortized");
  const pivot = buildPivot(portions, categories, actualMonths, fx, { kind: "top" });
  const actuals = new Map<string, Map<string, number>>();
  for (const r of pivot.rows) actuals.set(r.id ?? UNCAT, r.cells);

  const staffUsdByMonth = new Map(futureMonths.map((m) => [m, payrollForMonth(staff, m, fx).usd]));
  const forecast = buildForecast({ categories, actuals, pastMonths, futureMonths, overrides, staffUsdByMonth });
  const pf = planVsFact(categories, actuals, overrides, pfMonth);
  const pfPlan = pf.reduce((s, r) => s + (r.plan ?? 0), 0);
  const pfFact = pf.reduce((s, r) => s + r.fact, 0);
  const pfMonths = monthsBetween(addMonths(lastClosed, -11), lastClosed);
  const payrollCat = categories.find((c) => !c.parent_id && c.is_payroll);

  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ window: String(window), horizon: String(horizon), pf: pfMonth, ...patch });
    return `/expenses/forecast?${p}`;
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">ПРОГНОЗ</h1>
          <ExpensesNav />
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.15em]">
          <span className="text-muted-foreground">Среднее за</span>
          {WINDOWS.map((w) => <Link key={w} href={href({ window: String(w) })} className={`px-2 py-1 rounded border ${w === window ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}>{w} мес</Link>)}
          <span className="text-muted-foreground ml-2">Горизонт</span>
          {HORIZONS.map((h) => <Link key={h} href={href({ horizon: String(h) })} className={`px-2 py-1 rounded border ${h === horizon ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}>{h} мес</Link>)}
        </div>
      </header>

      <p className="text-sm text-muted-foreground max-w-4xl">
        Факт — расходы в USD с амортизацией за последние {window} закрытых месяца. Прогноз категории — среднее факта за окно;
        {payrollCat ? <> «{payrollCat.name}» — из раздела «Штат» (gross × доля месяца по датам, курс месяца или последний известный);</> : <> категория ФОТ не помечена — прогноз зарплат идёт по среднему;</>}
        {" "}любую будущую ячейку можно перезаписать (клик), ручные значения помечены и сохраняются. «🔒 план» записывает текущий прогноз месяца как план для таблицы план/факт.
        {pivot.missingFx.size > 0 ? <> <span className="text-warn">Нет курса:</span> {[...pivot.missingFx].sort().join(", ")}.</> : null}
      </p>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-48">Категория</TableHead>
              {pastMonths.map((m) => <TableHead key={m} className="text-right whitespace-nowrap text-muted-foreground">{shortMonthLabel(m)}</TableHead>)}
              <TableHead className="text-right whitespace-nowrap border-l">ср.</TableHead>
              {futureMonths.map((m) => {
                const lockValues = forecast.rows
                  .filter((r) => r.id && r.cells.get(m)?.kind !== "manual")
                  .map((r) => ({ category_id: r.id as string, amount_usd: r.cells.get(m)?.value ?? 0 }));
                return (
                  <TableHead key={m} className="text-right whitespace-nowrap">
                    {shortMonthLabel(m)} <LockMonthButton month={m} values={lockValues} />
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {forecast.rows.map((r) => {
              const avg = pastMonths.reduce((s, m) => s + (r.cells.get(m)?.value ?? 0), 0) / Math.max(1, pastMonths.filter((m) => r.cells.get(m)?.kind === "fact").length);
              return (
                <TableRow key={r.id ?? "none"} className={r.id === null ? "text-warn" : ""}>
                  <TableCell className="font-medium">
                    {r.label} {r.isPayroll ? <Badge variant="secondary">штат</Badge> : null}
                  </TableCell>
                  {pastMonths.map((m) => <TableCell key={m} className="text-right"><ForecastCell categoryId={r.id} month={m} value={r.cells.get(m)?.value ?? 0} kind={r.cells.get(m)?.kind ?? "none"} /></TableCell>)}
                  <TableCell className="text-right font-mono text-xs border-l text-muted-foreground">{avg > 0.5 ? fmtMoney(avg) : "·"}</TableCell>
                  {futureMonths.map((m) => <TableCell key={m} className="text-right"><ForecastCell categoryId={r.id} month={m} value={r.cells.get(m)?.value ?? 0} kind={r.cells.get(m)?.kind ?? "none"} /></TableCell>)}
                </TableRow>
              );
            })}
            <TableRow className="bg-muted/30 font-medium">
              <TableCell>Итого</TableCell>
              {pastMonths.map((m) => <TableCell key={m} className="text-right font-mono text-xs">{fmtMoney(forecast.totals.get(m) ?? 0)}</TableCell>)}
              <TableCell className="border-l" />
              {futureMonths.map((m) => <TableCell key={m} className="text-right font-mono text-xs">{fmtMoney(forecast.totals.get(m) ?? 0)}</TableCell>)}
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl tracking-wide">План / факт <span className="text-muted-foreground text-base">· {shortMonthLabel(pfMonth)}</span></h2>
          <div className="flex flex-wrap gap-1 font-mono text-[10px] uppercase tracking-[0.12em]">
            {pfMonths.map((m) => <Link key={m} href={href({ pf: m })} className={`px-2 py-1 rounded border ${m === pfMonth ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}>{shortMonthLabel(m)}</Link>)}
          </div>
        </div>
        {pf.length === 0 ? (
          <p className="text-sm text-muted-foreground">За этот месяц нет ни факта, ни зафиксированного плана.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Категория</TableHead>
                <TableHead className="text-right">План</TableHead>
                <TableHead className="text-right">Факт</TableHead>
                <TableHead className="text-right">Отклонение</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pf.map((r) => (
                <TableRow key={r.id ?? "none"}>
                  <TableCell>{r.label}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">{r.plan === null ? "—" : fmtMoney(r.plan)}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{fmtMoney(r.fact)}</TableCell>
                  <TableCell className={`text-right font-mono text-xs ${r.diff === null ? "text-muted-foreground" : r.diff > 0 ? "text-warn" : "text-good"}`}>
                    {r.diff === null ? "—" : `${r.diff > 0 ? "+" : ""}${fmtMoney(r.diff)}${r.plan ? ` (${Math.round((r.diff / r.plan) * 100)}%)` : ""}`}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/30 font-medium">
                <TableCell>Итого</TableCell>
                <TableCell className="text-right font-mono text-xs">{pfPlan > 0 ? fmtMoney(pfPlan) : "—"}</TableCell>
                <TableCell className="text-right font-mono text-xs">{fmtMoney(pfFact)}</TableCell>
                <TableCell className={`text-right font-mono text-xs ${pfPlan > 0 ? (pfFact - pfPlan > 0 ? "text-warn" : "text-good") : "text-muted-foreground"}`}>{pfPlan > 0 ? `${pfFact - pfPlan > 0 ? "+" : ""}${fmtMoney(pfFact - pfPlan)}` : "—"}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
        <p className="text-xs text-muted-foreground">План месяца — значения, зафиксированные кнопкой «🔒 план» или введённые вручную, пока месяц был в будущем.</p>
      </section>
    </div>
  );
}
