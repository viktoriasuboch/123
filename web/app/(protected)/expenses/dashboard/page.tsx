import Link from "next/link";
import { ExpensesNav } from "@/components/expenses/expenses-nav";
import { DashboardFilters, type DashQuery } from "@/components/expenses/dashboard-filters";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  listExpAccounts,
  listExpCategories,
  listFxRates,
  listSplitsFor,
  listTransactionsForPeriod,
} from "@/lib/data/expenses";
import {
  buildIncomePivot,
  buildPivot,
  drillRows,
  expandPortions,
  fxTable,
  type Mode,
  type Pivot,
} from "@/lib/expenses/analytics";
import { addMonths, currentMonthKey, isMonthKey, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { categoryLabelMap } from "@/lib/expenses/categories";
import { fmtAmount } from "@/lib/expenses/format";
import { LEGAL_ENTITY_LABEL, type LegalEntityValue } from "@/lib/schemas";
import { fmtDate, fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

type SP = Promise<{
  from?: string;
  to?: string;
  entity?: string;
  account?: string;
  mode?: string;
  cat?: string;
  sel?: string;
  m?: string;
}>;

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ExpensesDashboardPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const now = currentMonthKey();
  const to = isMonthKey(sp.to) ? sp.to : now;
  const from = isMonthKey(sp.from) && sp.from <= to ? sp.from : addMonths(to, -5);
  const mode: Mode = sp.mode === "cash" ? "cash" : "amortized";
  const query: DashQuery = {
    from,
    to,
    entity: sp.entity || undefined,
    account: UUID.test(sp.account ?? "") ? sp.account : undefined,
    mode,
  };
  const months = monthsBetween(from, to);
  const catParam = sp.cat && UUID.test(sp.cat) ? sp.cat : null;
  const sel = sp.sel === "all" || sp.sel === "none" || UUID.test(sp.sel ?? "") ? sp.sel! : null;
  const selMonth = isMonthKey(sp.m) ? sp.m : null;

  const [accounts, categories, fx] = await Promise.all([
    listExpAccounts(),
    listExpCategories(),
    listFxRates(addMonths(from, -24), to),
  ]);
  const scopedAccounts = accounts.filter(
    (a) => (!query.entity || a.legal_entity === query.entity) && (!query.account || a.id === query.account),
  );
  const accountIds = query.entity || query.account ? scopedAccounts.map((a) => a.id) : null;
  const txs = await listTransactionsForPeriod(from, to, accountIds);
  const splits = await listSplitsFor(txs.map((t) => t.id));
  const portions = expandPortions(txs, splits, mode);
  const fxt = fxTable(fx);

  const topPivot = buildPivot(portions, categories, months, fxt, { kind: "top" });
  const drillCat = catParam ? categories.find((c) => c.id === catParam && !c.parent_id) ?? null : null;
  const pivot = drillCat ? buildPivot(portions, categories, months, fxt, { kind: "children", parentId: drillCat.id }) : topPivot;
  const entityOf = new Map(accounts.map((a) => [a.id, a.legal_entity ?? "none"]));
  const incomePivot = buildIncomePivot(
    portions,
    entityOf,
    (e) => (e === "none" ? "Без юрлица" : (LEGAL_ENTITY_LABEL[e as LegalEntityValue] ?? e)),
    months,
    fxt,
  );
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const catLabel = categoryLabelMap(categories);
  const hasChildren = new Set(categories.filter((c) => c.parent_id).map((c) => c.parent_id as string));

  const base = new URLSearchParams();
  base.set("from", from);
  base.set("to", to);
  if (query.entity) base.set("entity", query.entity);
  if (query.account) base.set("account", query.account);
  base.set("mode", mode);
  const href = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams(base);
    if (drillCat) p.set("cat", drillCat.id);
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    return `/expenses/dashboard?${p}`;
  };

  const monthsWithData = months.filter((m) => (topPivot.columnTotals.get(m) ?? 0) > 0).length;
  const avg = monthsWithData > 0 ? topPivot.total / monthsWithData : 0;
  const top5 = topPivot.rows.filter((r) => r.id !== null).slice().sort((a, b) => b.total - a.total).slice(0, 5);
  const maxMonth = Math.max(0, ...months.map((m) => topPivot.columnTotals.get(m) ?? 0));

  let drill: ReturnType<typeof drillRows> = [];
  let drillTitle = "";
  if (sel) {
    const selId = sel === "all" ? "all" : sel === "none" ? null : sel.replace(/:self$/, "");
    const includeChildren = !drillCat && sel !== "all" && sel !== "none";
    drill = drillRows(portions, categories, fxt, {
      categoryId: selId,
      includeChildren,
      month: selMonth,
      months,
    });
    if (sel.endsWith(":self")) drill = drill.filter((d) => d.category_id === selId);
    const what = sel === "all" ? "Все категории" : sel === "none" ? "Без категории" : (catLabel.get(selId as string) ?? "Категория");
    drillTitle = `${what} · ${selMonth ? shortMonthLabel(selMonth) : `${shortMonthLabel(from)} — ${shortMonthLabel(to)}`}`;
  }
  const drillTotal = drill.reduce((s, d) => s + (d.usd ?? 0), 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">ДАШБОРД РАСХОДОВ</h1>
          <ExpensesNav />
        </div>
        <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
          {shortMonthLabel(from)} — {shortMonthLabel(to)} · {mode === "amortized" ? "с амортизацией" : "по факту оплаты"} · USD
        </div>
      </header>

      <DashboardFilters query={query} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} />

      {topPivot.missingFx.size > 0 ? (
        <div className="rounded-md border border-warn/50 bg-card p-3 text-sm">
          <span className="text-warn font-medium">Нет курса к USD:</span>{" "}
          {[...topPivot.missingFx].sort().join(", ")} — {topPivot.skipped} транзакций не вошли в суммы.{" "}
          <Link href="/expenses/fx" className="underline">Курсы</Link>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Всего за период" value={fmtMoney(topPivot.total)} />
        <Stat label="В среднем в месяц" value={fmtMoney(avg)} sub={`${monthsWithData} мес с данными`} />
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Топ категорий</div>
          {top5.length === 0 ? <div className="text-sm text-muted-foreground mt-1">—</div> : (
            <ol className="mt-1 space-y-0.5 text-sm">
              {top5.map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <span className="truncate">{r.label}</span>
                  <span className="font-mono">{fmtMoney(r.total)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Динамика</div>
          <div className="mt-2 flex items-end gap-1 h-16">
            {months.map((m) => {
              const v = topPivot.columnTotals.get(m) ?? 0;
              const h = maxMonth > 0 ? Math.max(2, Math.round((v / maxMonth) * 100)) : 2;
              return (
                <Link key={m} href={href({ sel: "all", m })} title={`${shortMonthLabel(m)}: ${fmtMoney(v)}`} className="flex-1 flex flex-col justify-end h-full">
                  <div className="w-full rounded-sm bg-primary/70 hover:bg-primary" style={{ height: `${h}%` }} />
                </Link>
              );
            })}
          </div>
          <div className="mt-1 flex gap-1 font-mono text-[9px] text-muted-foreground">
            {months.map((m) => <span key={m} className="flex-1 text-center truncate">{shortMonthLabel(m).slice(0, 3)}</span>)}
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          <Link href={href({ cat: null, sel: null, m: null })} className={drillCat ? "hover:text-foreground" : "text-foreground"}>Все категории</Link>
          {drillCat ? <><span>›</span><span className="text-foreground">{drillCat.name}</span></> : null}
          <span className="ml-auto normal-case tracking-normal">клик по строке — подкатегории, по ячейке — транзакции</span>
        </div>
        <PivotTable
          pivot={pivot}
          rowHref={(r) => {
            if (r.id === null) return href({ sel: "none", m: null });
            if (!drillCat && hasChildren.has(r.id)) return href({ cat: r.id, sel: null, m: null });
            return href({ sel: r.id, m: null });
          }}
          cellHref={(r, m) => href({ sel: r.id === null ? "none" : r.id, m })}
          colHref={(m) => href({ sel: "all", m })}
          totalHref={href({ sel: "all", m: null })}
        />
      </section>

      {sel ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl tracking-wide">
              {drillTitle} <span className="text-muted-foreground text-base">· {drill.length} · {fmtMoney(drillTotal)}</span>
            </h2>
            <Link href={href({ sel: null, m: null })} className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground">закрыть</Link>
          </div>
          {drill.length === 0 ? <p className="text-sm text-muted-foreground">Пусто.</p> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Дата</TableHead>
                  <TableHead>Счёт</TableHead>
                  <TableHead>Описание</TableHead>
                  <TableHead>Категория</TableHead>
                  <TableHead className="text-right">Сумма</TableHead>
                  <TableHead className="text-right">USD</TableHead>
                  <TableHead>Комментарий</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drill.slice(0, 500).map((d, i) => (
                  <TableRow key={`${d.tx.id}-${d.month}-${i}`}>
                    <TableCell className="whitespace-nowrap">
                      {fmtDate(d.tx.tx_date)}
                      {d.month !== d.tx.tx_date.slice(0, 7) ? <div className="text-[10px] text-muted-foreground">→ {shortMonthLabel(d.month)}</div> : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{accountName.get(d.tx.account_id) ?? "?"}</TableCell>
                    <TableCell className="max-w-sm truncate" title={d.tx.description}>
                      {d.tx.description}
                      {d.tx.amortize_months ? <Badge variant="outline" className="ml-1">разноска {d.tx.amortize_months} мес</Badge> : null}
                    </TableCell>
                    <TableCell className="text-xs">{d.category_id ? (catLabel.get(d.category_id) ?? "?") : <span className="text-warn">без категории</span>}</TableCell>
                    <TableCell className="text-right font-mono whitespace-nowrap">
                      {fmtAmount(d.amount, d.tx.currency)}
                      {d.amount !== d.tx.amount ? <div className="text-[10px] text-muted-foreground">из {fmtAmount(d.tx.amount, d.tx.currency)}</div> : null}
                    </TableCell>
                    <TableCell className="text-right font-mono whitespace-nowrap">{d.usd === null ? <span className="text-warn">нет курса</span> : fmtMoney(d.usd)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">{d.tx.comment ?? ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Link href="/expenses/transactions" className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground">
            → Все транзакции с правкой
          </Link>
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="font-display text-xl tracking-wide">Поступления по юрлицам <span className="text-muted-foreground text-base">· {fmtMoney(incomePivot.total)}</span></h2>
        {incomePivot.rows.length === 0 ? <p className="text-sm text-muted-foreground">Поступлений за период нет.</p> : <PivotTable pivot={incomePivot} />}
      </section>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border bg-card p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label}</div>
      <div className="font-display text-3xl mt-1">{value}</div>
      {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

function PivotTable({
  pivot,
  rowHref,
  cellHref,
  colHref,
  totalHref,
}: {
  pivot: Pivot;
  rowHref?: (r: Pivot["rows"][number]) => string;
  cellHref?: (r: Pivot["rows"][number], m: string) => string;
  colHref?: (m: string) => string;
  totalHref?: string;
}) {
  const cell = (v: number | undefined) => (v && v > 0.005 ? fmtMoney(v) : <span className="text-muted-foreground/40">·</span>);
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-48">Категория</TableHead>
            {pivot.months.map((m) => (
              <TableHead key={m} className="text-right whitespace-nowrap">
                {colHref ? <Link href={colHref(m)} className="hover:text-primary">{shortMonthLabel(m)}</Link> : shortMonthLabel(m)}
              </TableHead>
            ))}
            <TableHead className="text-right">Итого</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pivot.rows.length === 0 ? (
            <TableRow><TableCell colSpan={pivot.months.length + 2} className="text-muted-foreground">Нет данных за период.</TableCell></TableRow>
          ) : null}
          {pivot.rows.map((r) => (
            <TableRow key={r.id ?? "none"} className={r.id === null ? "text-warn" : ""}>
              <TableCell className="font-medium">
                {rowHref ? <Link href={rowHref(r)} className="hover:text-primary">{r.label}</Link> : r.label}
              </TableCell>
              {pivot.months.map((m) => (
                <TableCell key={m} className="text-right font-mono whitespace-nowrap">
                  {cellHref && (r.cells.get(m) ?? 0) > 0.005 ? <Link href={cellHref(r, m)} className="hover:text-primary">{cell(r.cells.get(m))}</Link> : cell(r.cells.get(m))}
                </TableCell>
              ))}
              <TableCell className="text-right font-mono font-medium whitespace-nowrap">
                {rowHref ? <Link href={rowHref(r)} className="hover:text-primary">{fmtMoney(r.total)}</Link> : fmtMoney(r.total)}
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="bg-muted/30 font-medium">
            <TableCell>Итого</TableCell>
            {pivot.months.map((m) => (
              <TableCell key={m} className="text-right font-mono whitespace-nowrap">
                {colHref ? <Link href={colHref(m)} className="hover:text-primary">{cell(pivot.columnTotals.get(m))}</Link> : cell(pivot.columnTotals.get(m))}
              </TableCell>
            ))}
            <TableCell className="text-right font-mono whitespace-nowrap">
              {totalHref ? <Link href={totalHref} className="hover:text-primary">{fmtMoney(pivot.total)}</Link> : fmtMoney(pivot.total)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
