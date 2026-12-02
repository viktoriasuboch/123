import Link from "next/link";
import { DashboardFilters, type DashQuery } from "@/components/expenses/dashboard-filters";
import { ExpensePivot, type PivotRowData } from "@/components/expenses/expense-pivot";
import { TxList } from "@/components/expenses/tx-list";
import { ManualTransactionDialog } from "@/components/expenses/manual-transaction-dialog";
import { listExpAccounts, listExpCategories, listFxRates, listTransactionsForPeriod } from "@/lib/data/expenses";
import {
  buildIncomePivot,
  buildPivot,
  drillRows,
  expandPortions,
  fxTable,
  type Mode,
  type Pivot,
} from "@/lib/expenses/analytics";
import { categoryLabelMap, categoryOptions } from "@/lib/expenses/categories";
import { payrollTopCategory } from "@/lib/expenses/payroll";
import { addMonths, currentMonthKey, isMonthKey, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { LEGAL_ENTITY_LABEL, type LegalEntityValue } from "@/lib/schemas";
import { fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

type SP = Promise<{
  from?: string;
  to?: string;
  entity?: string;
  account?: string;
  mode?: string;
  cat?: string;
  exact?: string;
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
  const cat = sp.cat === "all" || sp.cat === "none" || UUID.test(sp.cat ?? "") ? (sp.cat as string) : null;
  const exact = sp.exact === "1";
  const selMonth = isMonthKey(sp.m) ? sp.m : null;

  const [accounts, categories, fx] = await Promise.all([
    listExpAccounts(),
    listExpCategories(),
    listFxRates(addMonths(from, -24), to),
  ]);
  const scoped = accounts.filter(
    (a) => (!query.entity || a.legal_entity === query.entity) && (!query.account || a.id === query.account),
  );
  const txs = await listTransactionsForPeriod(from, to, query.entity || query.account ? scoped.map((a) => a.id) : null);
  const portions = expandPortions(txs, mode, categories);
  const fxt = fxTable(fx);
  const catOptions = categoryOptions(categories);
  const catLabel = categoryLabelMap(categories);
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));

  const base = new URLSearchParams({ from, to, mode });
  if (query.entity) base.set("entity", query.entity);
  if (query.account) base.set("account", query.account);
  const href = (extra: Record<string, string>) => `/expenses/dashboard?${new URLSearchParams({ ...Object.fromEntries(base), ...extra })}`;
  const backHref = `/expenses/dashboard?${base}`;
  const period = `${shortMonthLabel(from)} — ${shortMonthLabel(to)}`;

  if (cat) {
    const id = cat === "all" ? "all" : cat === "none" ? null : cat;
    const isTop = id !== null && id !== "all" && categories.some((c) => c.id === id && !c.parent_id);
    const drill = drillRows(portions, categories, fxt, {
      categoryId: id,
      includeChildren: isTop && !exact,
      month: selMonth,
      months,
    }).filter((d) => !exact || d.category_id === id);
    const total = drill.reduce((s, d) => s + (d.usd ?? 0), 0);
    const parentId = isTop ? (id as string) : (categories.find((c) => c.id === id)?.parent_id ?? null);
    const scopeMonths = selMonth ? [selMonth] : months;
    const breakdown = parentId
      ? buildPivot(portions, categories, scopeMonths, fxt, { kind: "children", parentId }).rows
          .filter((r) => r.total > 0.005)
          .map((r) => {
            const self = r.id?.endsWith(":self") ?? false;
            const chId = self ? parentId : (r.id as string);
            return {
              key: r.id ?? "x",
              label: self ? "без подкатегории" : r.label,
              total: r.total,
              active: self ? exact && id === parentId : !exact && id === chId,
              href: href({ cat: chId, ...(self ? { exact: "1" } : {}), ...(selMonth ? { m: selMonth } : {}) }),
            };
          })
      : [];
    const parentHref = parentId ? href({ cat: parentId, ...(selMonth ? { m: selMonth } : {}) }) : null;
    const payrollTop = payrollTopCategory(categories);
    const isPayroll = !!payrollTop && (id === payrollTop.id || parentId === payrollTop.id);
    const title =
      cat === "all" ? "Все расходы" : cat === "none" ? "Без категории" : `${catLabel.get(cat) ?? "Категория"}${exact ? " (без подкатегории)" : ""}`;
    return (
      <div className="space-y-5">
        <Link href={backHref} className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground">
          ← Дашборд
        </Link>
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl text-primary tracking-wide">{title}</h1>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground mt-1">
              {selMonth ? shortMonthLabel(selMonth) : period} · {mode === "amortized" ? "с амортизацией" : "по факту оплаты"}
            </p>
          </div>
          <div className="text-right">
            <div className="font-display text-3xl">{fmtMoney(total)}</div>
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{drill.length} транзакций</div>
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              {UUID.test(cat) ? (
                <ManualTransactionDialog
                  accounts={accounts.filter((a) => a.is_active !== false).map((a) => ({ id: a.id, name: a.name, currency: a.currency }))}
                  categories={catOptions}
                  defaultCategoryId={cat}
                  label="+ Расход вручную"
                />
              ) : null}
              {isPayroll ? (
                <Link
                  href={`/expenses/payroll?m=${selMonth ?? to}`}
                  className="inline-flex rounded border border-primary/60 px-3 py-1.5 text-sm text-primary hover:bg-primary/10"
                >
                  Внести ФОТ вручную →
                </Link>
              ) : null}
            </div>
          </div>
        </header>
        <DashboardFilters
          query={{ ...query, month: selMonth ?? undefined }}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          keep={{ cat, ...(exact ? { exact: "1" } : {}) }}
        />
        {breakdown.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href={parentHref as string}
              className={`rounded border px-3 py-1.5 text-sm ${isTop && !exact ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}
            >
              Все подкатегории
            </Link>
            {breakdown.map((b) => (
              <Link
                key={b.key}
                href={b.href}
                className={`rounded border px-3 py-1.5 text-sm ${b.active ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}
              >
                {b.label} <span className="ml-1 font-mono text-xs text-muted-foreground">{fmtMoney(b.total)}</span>
              </Link>
            ))}
          </div>
        ) : null}
        {drill.length === 0 ? (
          <p className="text-sm text-muted-foreground">Транзакций нет.</p>
        ) : (
          <TxList
            rows={drill.slice(0, 1000).map((d) => ({ tx: d.tx, amount: d.amount, month: d.month, usd: d.usd }))}
            categories={catOptions}
            accountName={accountName}
            showUsd
          />
        )}
      </div>
    );
  }

  const top = buildPivot(portions, categories, months, fxt, { kind: "top" });
  const hasChildren = new Set(categories.filter((c) => c.parent_id).map((c) => c.parent_id as string));
  const toCells = (p: Pivot["rows"][number], catKey: string, extra: Record<string, string> = {}) =>
    months.map((m) => ({ value: p.cells.get(m) ?? 0, href: href({ cat: catKey, m, ...extra }) }));
  const rows: PivotRowData[] = top.rows.map((r) => {
    const key = r.id ?? "none";
    const children =
      r.id && hasChildren.has(r.id)
        ? buildPivot(portions, categories, months, fxt, { kind: "children", parentId: r.id }).rows.map((ch) => {
            const self = ch.id?.endsWith(":self") ?? false;
            const chId = self ? (r.id as string) : (ch.id as string);
            const extra: Record<string, string> = self ? { exact: "1" } : {};
            return {
              key: ch.id ?? `${key}-x`,
              label: ch.label,
              href: href({ cat: chId, ...extra }),
              cells: toCells(ch, chId, extra),
              total: ch.total,
            };
          })
        : undefined;
    return {
      key,
      label: r.label,
      href: href({ cat: key }),
      cells: toCells(r, key),
      total: r.total,
      warn: r.id === null,
      children,
    };
  });

  const monthsWithData = months.filter((m) => (top.columnTotals.get(m) ?? 0) > 0).length;
  const avg = monthsWithData > 0 ? top.total / monthsWithData : 0;
  const top5 = top.rows.filter((r) => r.id !== null).slice().sort((a, b) => b.total - a.total).slice(0, 5);
  const maxMonth = Math.max(0, ...months.map((m) => top.columnTotals.get(m) ?? 0));
  const income = buildIncomePivot(
    portions,
    new Map(accounts.map((a) => [a.id, a.legal_entity ?? "none"])),
    (e) => (e === "none" ? "Без юрлица" : (LEGAL_ENTITY_LABEL[e as LegalEntityValue] ?? e)),
    months,
    fxt,
  );

  return (
    <div className="space-y-6">
      <DashboardFilters query={query} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} />

      {top.missingFx.size > 0 ? (
        <div className="rounded-md border border-warn/50 bg-card p-3 text-sm">
          <span className="text-warn font-medium">Нет курса к USD:</span> {[...top.missingFx].sort().join(", ")} — {top.skipped} транзакций не вошли в суммы.{" "}
          <Link href="/expenses/fx" className="underline">Курсы</Link>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Всего · ${period}`} value={fmtMoney(top.total)} />
        <Stat label="В среднем в месяц" value={fmtMoney(avg)} sub={`${monthsWithData} мес с данными`} />
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Топ категорий</div>
          {top5.length === 0 ? <div className="text-sm text-muted-foreground mt-1">—</div> : (
            <ol className="mt-1 space-y-0.5 text-sm">
              {top5.map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <Link href={href({ cat: r.id as string })} className="truncate hover:text-primary">{r.label}</Link>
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
              const v = top.columnTotals.get(m) ?? 0;
              const h = maxMonth > 0 ? Math.max(2, Math.round((v / maxMonth) * 100)) : 2;
              return (
                <Link key={m} href={href({ cat: "all", m })} title={`${shortMonthLabel(m)}: ${fmtMoney(v)}`} className="flex-1 flex flex-col justify-end h-full">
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

      <ExpensePivot
        monthLabels={months.map(shortMonthLabel)}
        rows={rows}
        totals={months.map((m) => top.columnTotals.get(m) ?? 0)}
        totalsHrefs={months.map((m) => href({ cat: "all", m }))}
        grandTotal={top.total}
        grandHref={href({ cat: "all" })}
      />

      {income.rows.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-display text-xl tracking-wide">
            Поступления по юрлицам <span className="text-muted-foreground text-base">· {fmtMoney(income.total)}</span>
          </h2>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium min-w-56">Юрлицо</th>
                  {months.map((m) => <th key={m} className="px-3 py-2 text-right font-medium">{shortMonthLabel(m)}</th>)}
                  <th className="px-3 py-2 text-right font-medium">Итого</th>
                </tr>
              </thead>
              <tbody>
                {income.rows.map((r) => (
                  <tr key={r.id ?? "x"} className="border-b">
                    <td className="px-3 py-2">{r.label}</td>
                    {months.map((m) => (
                      <td key={m} className="px-3 py-2 text-right font-mono text-xs">{(r.cells.get(m) ?? 0) > 0.005 ? fmtMoney(r.cells.get(m) ?? 0) : "·"}</td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono text-xs">{fmtMoney(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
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
