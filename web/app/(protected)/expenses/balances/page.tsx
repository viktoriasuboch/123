import Link from "next/link";
import { ExpensesNav } from "@/components/expenses/expenses-nav";
import { BalanceCell } from "@/components/expenses/balance-cell";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAllBalances, listExpAccounts, listFxRates } from "@/lib/data/expenses";
import { fxTable, usdRate } from "@/lib/expenses/analytics";
import { addMonths, currentMonthKey, isMonthKey, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { LEGAL_ENTITY_LABEL } from "@/lib/schemas";
import { fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

type SP = Promise<{ from?: string; to?: string }>;

export default async function BalancesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const now = currentMonthKey();
  const to = isMonthKey(sp.to) ? sp.to : now;
  const from = isMonthKey(sp.from) && sp.from <= to ? sp.from : addMonths(to, -11);
  const months = monthsBetween(from, to);
  const [accounts, balances, rates] = await Promise.all([
    listExpAccounts(),
    listAllBalances(from),
    listFxRates(from, to),
  ]);
  const fx = fxTable(rates);
  const byKey = new Map(balances.map((b) => [`${b.account_id}|${b.month.slice(0, 7)}`, b]));
  const visible = accounts.filter((a) => a.is_active !== false || balances.some((b) => b.account_id === a.id));

  const totals = new Map<string, { usd: number; missing: string[] }>();
  for (const m of months) {
    let usd = 0;
    const missing: string[] = [];
    for (const a of visible) {
      const b = byKey.get(`${a.id}|${m}`);
      if (!b) continue;
      const rate = usdRate(fx, a.currency, m);
      if (rate === null) missing.push(a.currency);
      else usd += b.balance * rate;
    }
    totals.set(m, { usd, missing: [...new Set(missing)] });
  }
  const maxTotal = Math.max(0, ...months.map((m) => totals.get(m)?.usd ?? 0));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">БАЛАНСЫ</h1>
          <ExpensesNav />
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          <Link href={`/expenses/balances?from=${addMonths(from, -12)}&to=${to}`} className="hover:text-foreground">← раньше</Link>
          <span>{shortMonthLabel(from)} — {shortMonthLabel(to)}</span>
          {to < now ? <Link href={`/expenses/balances?from=${addMonths(from, 12)}&to=${addMonths(to, 12) > now ? now : addMonths(to, 12)}`} className="hover:text-foreground">позже →</Link> : null}
        </div>
      </header>

      <p className="text-sm text-muted-foreground max-w-3xl">
        Остаток на конец месяца в валюте счёта. Заполняется из выписки при подтверждении импорта или вручную — клик по ячейке.
        Итог в USD считается по курсу месяца; пустая ячейка в итог не входит.
      </p>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-44">Счёт</TableHead>
              <TableHead>Вал.</TableHead>
              {months.map((m) => <TableHead key={m} className="text-right whitespace-nowrap">{shortMonthLabel(m)}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((a) => (
              <TableRow key={a.id} className={a.is_active === false ? "opacity-50" : ""}>
                <TableCell>
                  <Link href={`/expenses/accounts/${a.id}`} className="font-medium hover:text-primary">{a.name}</Link>
                  <div className="text-[10px] text-muted-foreground">{a.legal_entity ? LEGAL_ENTITY_LABEL[a.legal_entity] : "без юрлица"}</div>
                </TableCell>
                <TableCell className="font-mono text-xs">{a.currency}</TableCell>
                {months.map((m) => {
                  const b = byKey.get(`${a.id}|${m}`);
                  return (
                    <TableCell key={m} className="text-right">
                      <BalanceCell accountId={a.id} month={m} value={b?.balance ?? null} source={b?.source ?? null} />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
            <TableRow className="bg-muted/30 font-medium">
              <TableCell>Итого в USD</TableCell>
              <TableCell className="font-mono text-xs">USD</TableCell>
              {months.map((m) => {
                const t = totals.get(m)!;
                return (
                  <TableCell key={m} className="text-right font-mono whitespace-nowrap" title={t.missing.length ? `Нет курса: ${t.missing.join(", ")}` : undefined}>
                    {t.usd > 0 ? fmtMoney(t.usd) : <span className="text-muted-foreground/40">·</span>}
                    {t.missing.length ? <span className="ml-1 text-warn">!</span> : null}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <section className="rounded-md border bg-card p-4">
        <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Динамика итога в USD</div>
        <div className="mt-2 flex items-end gap-1 h-20">
          {months.map((m) => {
            const v = totals.get(m)?.usd ?? 0;
            const h = maxTotal > 0 ? Math.max(2, Math.round((v / maxTotal) * 100)) : 2;
            return (
              <div key={m} title={`${shortMonthLabel(m)}: ${fmtMoney(v)}`} className="flex-1 flex flex-col justify-end h-full">
                <div className="w-full rounded-sm bg-primary/70" style={{ height: `${h}%` }} />
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex gap-1 font-mono text-[9px] text-muted-foreground">
          {months.map((m) => <span key={m} className="flex-1 text-center truncate">{shortMonthLabel(m).slice(0, 3)}</span>)}
        </div>
      </section>
    </div>
  );
}
