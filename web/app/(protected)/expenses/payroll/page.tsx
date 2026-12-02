import Link from "next/link";
import { PayrollMonthForm } from "@/components/expenses/payroll-month-form";
import { TxList } from "@/components/expenses/tx-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listExpAccounts, listExpCategories, listFxRates, listTransactionsInCategories } from "@/lib/data/expenses";
import { fxTable, usdRate } from "@/lib/expenses/analytics";
import { categoryOptions } from "@/lib/expenses/categories";
import { fmtAmount } from "@/lib/expenses/format";
import { addMonths, currentMonthKey, isMonthKey, monthKeyOf, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { PAYROLL_ENTITY_SUFFIX, excludedCategoryIds, payrollAccounts, payrollColumns, type PayrollEntity } from "@/lib/expenses/payroll";
import { LEGAL_ENTITY_LABEL, LegalEntity, type ExpTransaction, type LegalEntityValue } from "@/lib/schemas";
import { fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

type SP = Promise<{ m?: string }>;

const navClass = "px-2 py-1 rounded border border-border hover:border-primary/60 hover:text-primary";

export default async function PayrollPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const month = isMonthKey(sp.m) ? sp.m : addMonths(currentMonthKey(), -1);
  const histMonths = monthsBetween(addMonths(month, -11), month).reverse();
  const [accounts, categories, rates] = await Promise.all([
    listExpAccounts(),
    listExpCategories(),
    listFxRates(addMonths(month, -12), month),
  ]);
  const fx = fxTable(rates);
  const columns = payrollColumns(categories);
  const columnIds = new Set(columns.map((c) => c.id));
  const excluded = excludedCategoryIds(categories);
  const manual = payrollAccounts(accounts);
  const manualIds = new Set([...manual.values()].map((a) => a.id));
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const txs = (await listTransactionsInCategories([...columnIds, ...excluded], histMonths[histMonths.length - 1], month)).filter(
    (t) => t.direction === "expense" && !t.is_internal_transfer,
  );
  const usd = (t: ExpTransaction) => {
    const r = usdRate(fx, t.currency, monthKeyOf(t.tx_date));
    return r === null ? null : t.amount * r;
  };
  const entities = LegalEntity.options;

  const initial: Record<string, Record<string, number>> = {};
  const bank: Record<string, number | null> = Object.fromEntries(entities.map((e) => [e, 0]));
  const byAccount = new Map<string, { count: number; amount: number; usd: number | null }>();
  const monthBank: ExpTransaction[] = [];
  type Hist = { manual: Map<string, number>; other: number; bank: number; missing: number };
  const hist = new Map<string, Hist>(histMonths.map((m) => [m, { manual: new Map(), other: 0, bank: 0, missing: 0 }]));

  for (const t of txs) {
    const m = monthKeyOf(t.tx_date);
    const h = hist.get(m);
    const v = usd(t);
    const acc = accById.get(t.account_id);
    if (excluded.has(t.category_id ?? "")) {
      if (h) {
        if (v === null) h.missing++;
        else h.bank += v;
      }
      if (m !== month) continue;
      monthBank.push(t);
      const e = acc?.legal_entity;
      if (e) bank[e] = v === null || bank[e] === null ? null : (bank[e] as number) + v;
      const b = byAccount.get(t.account_id) ?? { count: 0, amount: 0, usd: 0 };
      b.count++;
      b.amount += t.amount;
      b.usd = v === null || b.usd === null ? null : b.usd + v;
      byAccount.set(t.account_id, b);
      continue;
    }
    if (manualIds.has(t.account_id) && acc) {
      const pe: PayrollEntity = acc.legal_entity ?? "all";
      if (h) h.manual.set(pe, (h.manual.get(pe) ?? 0) + t.amount);
      const k = t.category_id ?? "";
      if (m === month && columnIds.has(k)) {
        const row = (initial[pe] ??= {});
        row[k] = (row[k] ?? 0) + t.amount;
      }
      continue;
    }
    if (h) {
      if (v === null) h.missing++;
      else h.other += v;
    }
  }

  const sharedLabels = columns.filter((c) => c.shared).map((c) => c.label);
  const rows: Array<{ entity: PayrollEntity; label: string; hint: string }> = entities.map((e: LegalEntityValue) => ({
    entity: e,
    label: PAYROLL_ENTITY_SUFFIX[e],
    hint: LEGAL_ENTITY_LABEL[e],
  }));
  if (sharedLabels.length) rows.push({ entity: "all", label: "Все юрлица", hint: `одной суммой: ${sharedLabels.join(", ")}` });
  const histCols: PayrollEntity[] = [...entities, ...(sharedLabels.length ? (["all"] as const) : [])];
  const accountsBank = [...byAccount.entries()]
    .map(([id, b]) => ({ id, account: accById.get(id), ...b }))
    .sort((a, b) => (a.account?.sort_order ?? 0) - (b.account?.sort_order ?? 0));
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-4xl text-primary tracking-wider">ФОТ</h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Здесь вручную вносится вся статья «Затраты на оплату труда» — по месяцу и юрлицу, в USD: каждая
            подкатегория отдельной колонкой. Внесённые суммы идут в расходы. Зарплатные выплаты из банковских выписок
            лежат в «ФОТ из выписок»: видны для сверки, в расходы не попадают. ФСЗН из выписок считается как
            ФСЗН − ФСЗН/35.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em]">
          <Link href={`/expenses/payroll?m=${addMonths(month, -1)}`} className={navClass}>‹</Link>
          <span className="px-2 py-1 text-sm normal-case tracking-normal font-sans">{shortMonthLabel(month)}</span>
          <Link href={`/expenses/payroll?m=${addMonths(month, 1)}`} className={navClass}>›</Link>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-xl tracking-wide">Ввод за {shortMonthLabel(month)}</h2>
        {columns.length === 0 ? (
          <p className="text-sm text-destructive">Нет категории с отметкой ФОТ или у неё нет подкатегорий.</p>
        ) : (
          <PayrollMonthForm key={month} month={month} columns={columns} entities={rows} initial={initial} bank={bank} />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl tracking-wide">
          По выпискам за {shortMonthLabel(month)} <span className="text-muted-foreground text-base">· не в расходах</span>
        </h2>
        {accountsBank.length === 0 ? (
          <p className="text-sm text-muted-foreground">В выписках этого месяца зарплатных выплат нет.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {accountsBank.map((b) => (
                <Link key={b.id} href={`/expenses/accounts/${b.id}`} className="rounded border bg-card px-3 py-2 text-sm hover:border-primary/60">
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {b.account?.name ?? "?"} · {b.count}
                  </div>
                  {fmtAmount(b.amount, b.account?.currency ?? "")}
                  {b.account?.currency !== "USD" ? (
                    <span className="text-xs text-muted-foreground"> ≈ {b.usd === null ? "нет курса" : fmtMoney(b.usd)}</span>
                  ) : null}
                </Link>
              ))}
            </div>
            <TxList
              rows={monthBank.map((tx) => ({ tx, usd: usd(tx) }))}
              categories={categoryOptions(categories)}
              accountName={accountName}
              showUsd
            />
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl tracking-wide">По месяцам</h2>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Месяц</TableHead>
                {histCols.map((e) => (
                  <TableHead key={e} className="text-right">{e === "all" ? "Все юрлица" : PAYROLL_ENTITY_SUFFIX[e]}</TableHead>
                ))}
                <TableHead className="text-right" title="Затраты на оплату труда на обычных счетах: история 2026, выплаты из выписок, которые ещё считаются расходом (например, Фриланс), корпоративная карта">
                  Прочие счета
                </TableHead>
                <TableHead className="text-right">Итого в расходах</TableHead>
                <TableHead className="text-right">По выпискам (не в расходах)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {histMonths.map((m) => {
                const h = hist.get(m) as Hist;
                const manualSum = [...h.manual.values()].reduce((s, v) => s + v, 0);
                return (
                  <TableRow key={m} className={m === month ? "bg-muted/40" : undefined}>
                    <TableCell>
                      <Link href={`/expenses/payroll?m=${m}`} className="hover:text-primary">{shortMonthLabel(m)}</Link>
                    </TableCell>
                    {histCols.map((e) => (
                      <TableCell key={e} className="text-right tabular-nums">{h.manual.get(e) ? fmtMoney(h.manual.get(e) as number) : "—"}</TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums text-muted-foreground">{h.other ? fmtMoney(h.other) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{fmtMoney(manualSum + h.other)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {h.bank ? fmtMoney(h.bank) : "—"}
                      {h.missing ? <span className="text-warn" title="Нет курса для части операций"> !</span> : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
