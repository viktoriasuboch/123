import Link from "next/link";
import { AmortizeBadge } from "@/components/expenses/amortize-badge";
import { ManualTransactionDialog } from "@/components/expenses/manual-transaction-dialog";
import { TxEditButton } from "@/components/expenses/tx-edit-button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAmortizedTransactions, listExpAccounts, listExpCategories, listFxRates } from "@/lib/data/expenses";
import { fxTable, usdRate } from "@/lib/expenses/analytics";
import { categoryLabelMap, categoryOptions } from "@/lib/expenses/categories";
import { fmtAmount } from "@/lib/expenses/format";
import { addMonths, currentMonthKey, monthKeyOf, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

type SP = Promise<{ view?: string }>;
type Status = "active" | "planned" | "closed";

const STATUS_LABEL: Record<Status, string> = { active: "Активен", planned: "Впереди", closed: "Закрыт" };

export default async function AmortizationPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const view = sp.view === "all" ? "all" : "active";
  const now = currentMonthKey();
  const [txs, accounts, categories, rates] = await Promise.all([
    listAmortizedTransactions(),
    listExpAccounts(),
    listExpCategories(),
    listFxRates(),
  ]);
  const fx = fxTable(rates);
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const catLabel = categoryLabelMap(categories);
  const catOptions = categoryOptions(categories);

  const rows = txs
    .filter((t) => t.direction === "expense" && !t.is_internal_transfer && t.amortize_months && t.amortize_from)
    .map((t) => {
      const n = t.amortize_months as number;
      const from = monthKeyOf(t.amortize_from as string);
      const to = addMonths(from, n - 1);
      const elapsed = from >= now ? 0 : Math.min(n, monthsBetween(from, addMonths(now, -1)).length);
      const left = n - elapsed;
      const rate = usdRate(fx, t.currency, monthKeyOf(t.tx_date));
      const usd = rate === null ? null : t.amount * rate;
      const monthly = usd === null ? null : usd / n;
      const status: Status = to < now ? "closed" : from > now ? "planned" : "active";
      return { t, n, from, to, left, usd, monthly, leftUsd: monthly === null ? null : monthly * left, status };
    })
    .filter((r) => view === "all" || r.status !== "closed")
    .sort((a, b) => (a.status === b.status ? (a.to < b.to ? -1 : 1) : a.status === "closed" ? 1 : b.status === "closed" ? -1 : 0));

  const live = rows.filter((r) => r.status !== "closed");
  const thisMonth = rows.filter((r) => r.from <= now && r.to >= now).reduce((s, r) => s + (r.monthly ?? 0), 0);
  const leftTotal = live.reduce((s, r) => s + (r.leftUsd ?? 0), 0);
  const manualAccounts = accounts.filter((a) => a.is_active !== false).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const tab = (v: "active" | "all", label: string) => (
    <Link
      href={v === "all" ? "/expenses/amortization?view=all" : "/expenses/amortization"}
      className={`px-3 py-1.5 rounded border transition ${view === v ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-4xl text-primary tracking-wider">АМОРТИЗАЦИЯ</h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Расходы, разнесённые по месяцам: в дашборде «С амортизацией» каждый месяц получает свою долю, «По факту
            оплаты» — вся сумма в месяц оплаты. Разнести любую операцию — бейдж в строке или ✎ → «Разнести по
            месяцам…»; новую покупку — «+ Операция» с полем «Разнести на».
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em]">
          {tab("active", `Активные · ${live.length}`)}
          {tab("all", "Все")}
          <ManualTransactionDialog accounts={manualAccounts} categories={catOptions} label="+ Разнести покупку" amortize />
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">В расходах {shortMonthLabel(now)}</div>
          <div className="font-display text-2xl">{fmtMoney(thisMonth)}</div>
        </div>
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Осталось разнести, с {shortMonthLabel(now)}</div>
          <div className="font-display text-2xl">{fmtMoney(leftTotal)}</div>
        </div>
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Активных позиций</div>
          <div className="font-display text-2xl">{live.length}</div>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Разнесённых расходов пока нет.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Расход</TableHead>
                <TableHead>Категория</TableHead>
                <TableHead className="text-right">Сумма</TableHead>
                <TableHead>Период</TableHead>
                <TableHead className="text-right">В месяц</TableHead>
                <TableHead className="text-right">Осталось</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.t.id} className={r.status === "closed" ? "opacity-60" : undefined}>
                  <TableCell className="max-w-md">
                    <div className="whitespace-normal">{r.t.description}</div>
                    <div className="text-xs text-muted-foreground">{accountName.get(r.t.account_id) ?? "?"} · оплата {shortMonthLabel(monthKeyOf(r.t.tx_date))}</div>
                  </TableCell>
                  <TableCell className="text-sm">{r.t.category_id ? catLabel.get(r.t.category_id) : <span className="text-warn">без категории</span>}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">
                    {fmtAmount(r.t.amount, r.t.currency)}
                    {r.t.currency !== "USD" ? <div className="text-xs text-muted-foreground">{r.usd === null ? "нет курса" : fmtMoney(r.usd)}</div> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    <AmortizeBadge tx={r.t} suggested={null} />
                    <div className="text-xs text-muted-foreground">{shortMonthLabel(r.from)} — {shortMonthLabel(r.to)}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.monthly === null ? "—" : fmtMoney(r.monthly)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">
                    {r.left > 0 ? (
                      <>
                        {r.leftUsd === null ? "—" : fmtMoney(r.leftUsd)}
                        <div className="text-xs text-muted-foreground">{r.left} мес</div>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.status === "active" ? "secondary" : "outline"}>{STATUS_LABEL[r.status]}</Badge>
                  </TableCell>
                  <TableCell>
                    <TxEditButton tx={r.t} categories={catOptions} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={4}>Итого активные</TableCell>
                <TableCell className="text-right tabular-nums">{fmtMoney(thisMonth)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtMoney(leftTotal)}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}
    </div>
  );
}
