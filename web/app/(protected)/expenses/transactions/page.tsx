import Link from "next/link";
import { ExpensesNav } from "@/components/expenses/expenses-nav";
import { TransactionsFilters, type TxQuery } from "@/components/expenses/transactions-filters";
import { TxCategoryCell, TxCommentCell, TxInternalToggle } from "@/components/expenses/tx-editable-cells";
import { AmortizeBadge } from "@/components/expenses/amortize-badge";
import { TxBulkBar, TxSelectAll, TxSelectBox, TxSelectionProvider } from "@/components/expenses/tx-bulk";
import { AutoPairButton, ReapplyRulesButton } from "@/components/expenses/rule-buttons";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  countUncategorized,
  listExpAccounts,
  listExpCategories,
  listExpTransactions,
} from "@/lib/data/expenses";
import { categoryOptions } from "@/lib/expenses/categories";
import { fmtSigned } from "@/lib/expenses/format";
import { fmtDate } from "@/lib/calc";

export const dynamic = "force-dynamic";

const LIMIT = 500;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<TxQuery> }) {
  const sp = await searchParams;
  const query: TxQuery = {
    from: ISO.test(sp.from ?? "") ? sp.from : undefined,
    to: ISO.test(sp.to ?? "") ? sp.to : undefined,
    entity: sp.entity || undefined,
    account: UUID.test(sp.account ?? "") ? sp.account : undefined,
    category: UUID.test(sp.category ?? "") ? sp.category : undefined,
    uncat: sp.uncat === "1" ? "1" : undefined,
    internal: sp.internal === "exclude" || sp.internal === "only" ? sp.internal : undefined,
    q: sp.q?.trim() || undefined,
  };

  const [accounts, categories, uncategorized] = await Promise.all([
    listExpAccounts(),
    listExpCategories(),
    countUncategorized(),
  ]);
  const transactions = await listExpTransactions({
    from: query.from,
    to: query.to,
    entity: query.entity,
    account: query.account,
    category: query.category,
    uncategorized: query.uncat === "1",
    internal: query.internal === "exclude" || query.internal === "only" ? query.internal : undefined,
    q: query.q,
    limit: LIMIT,
  });
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const accountOptions = accounts.map((a) => ({ id: a.id, name: a.name }));
  const catOptions = categoryOptions(categories);
  const amortDefault = new Map(catOptions.map((c) => [c.id, c.default_amortize_months]));

  const expenses = transactions.filter((t) => t.direction === "expense" && !t.is_internal_transfer);
  const byCurrency = new Map<string, number>();
  for (const t of expenses) byCurrency.set(t.currency, (byCurrency.get(t.currency) ?? 0) + t.amount);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">
            {query.uncat === "1" ? "БЕЗ КАТЕГОРИИ" : "ТРАНЗАКЦИИ"}
          </h1>
          <ExpensesNav />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/expenses/transactions?uncat=1"
            className={`font-mono text-[10px] uppercase tracking-[0.15em] px-3 py-1.5 rounded border ${uncategorized > 0 ? "border-warn/60 text-warn" : "border-border text-muted-foreground"}`}
          >
            Без категории: {uncategorized}
          </Link>
          <ReapplyRulesButton />
          <AutoPairButton />
        </div>
      </header>

      <TransactionsFilters query={query} accounts={accountOptions} categories={catOptions} />

      <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
        <span>Показано: {transactions.length}{transactions.length >= LIMIT ? ` (лимит ${LIMIT}, сузь фильтр)` : ""}</span>
        {[...byCurrency.entries()].map(([cur, sum]) => (
          <span key={cur}>Расходы {cur}: {sum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        ))}
      </div>

      {catOptions.length === 0 ? (
        <p className="text-sm text-warn">Категорий ещё нет — заведи дерево в разделе «Категории», иначе назначать нечего.</p>
      ) : null}

      {transactions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ничего не найдено.</p>
      ) : (
        <TxSelectionProvider>
        <TxBulkBar categories={catOptions} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <TxSelectAll ids={transactions.filter((t) => !t.is_internal_transfer).map((t) => t.id)} />
              </TableHead>
              <TableHead>Дата</TableHead>
              <TableHead>Счёт</TableHead>
              <TableHead>Описание</TableHead>
              <TableHead className="text-right">Сумма</TableHead>
              <TableHead>Категория</TableHead>
              <TableHead>Комментарий</TableHead>
              <TableHead title="Внутренний перевод">Внутр.</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((t) => (
              <TableRow key={t.id} className={t.is_internal_transfer ? "opacity-60" : ""}>
                <TableCell><TxSelectBox id={t.id} disabled={t.is_internal_transfer === true} /></TableCell>
                <TableCell className="whitespace-nowrap">{fmtDate(t.tx_date)}</TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{accountName.get(t.account_id) ?? "?"}</TableCell>
                <TableCell className="max-w-sm">
                  <div className="truncate" title={t.description}>{t.description}</div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-1 items-center">
                    {t.counterparty ? <span>{t.counterparty}</span> : null}
                    {t.source === "manual" ? <Badge variant="outline">вручную</Badge> : null}
                    <AmortizeBadge tx={t} suggested={!t.amortize_months && t.category_id ? (amortDefault.get(t.category_id) ?? null) : null} />
                    {t.rule_id ? <span title="Категория присвоена правилом">⚙</span> : null}
                  </div>
                </TableCell>
                <TableCell className={`text-right font-mono whitespace-nowrap ${t.direction === "income" ? "text-good" : ""}`}>
                  {fmtSigned(t.amount, t.direction, t.currency)}
                </TableCell>
                <TableCell>
                  <TxCategoryCell tx={t} categories={catOptions} accounts={accountOptions} />
                </TableCell>
                <TableCell className="min-w-40"><TxCommentCell id={t.id} value={t.comment ?? null} /></TableCell>
                <TableCell><TxInternalToggle id={t.id} internal={t.is_internal_transfer === true} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </TxSelectionProvider>
      )}
    </div>
  );
}
