import Link from "next/link";
import { notFound } from "next/navigation";
import { SettingsNav } from "@/components/expenses/settings-nav";
import { UploadStatementForm } from "@/components/expenses/upload-statement-form";
import { ManualTransactionDialog } from "@/components/expenses/manual-transaction-dialog";
import { TxList } from "@/components/expenses/tx-list";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  countAccountTransactions,
  getExpAccount,
  listAccountBalances,
  listAccountTransactions,
  listExpCategories,
  listExpImports,
  listTransactionsInCategories,
} from "@/lib/data/expenses";
import { addMonths, currentMonthKey, monthKeyOf, shortMonthLabel } from "@/lib/expenses/months";
import { excludedCategoryIds } from "@/lib/expenses/payroll";
import { categoryOptions } from "@/lib/expenses/categories";
import { getParser, listParsers } from "@/lib/expenses/parsers";
import { fmtAmount } from "@/lib/expenses/format";
import { ACCOUNT_KIND_LABEL, LEGAL_ENTITY_LABEL } from "@/lib/schemas";
import { fmtDate } from "@/lib/calc";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function AccountPage({ params }: { params: Params }) {
  const { id } = await params;
  const account = await getExpAccount(id);
  if (!account) notFound();

  const [imports, transactions, txCount, balances, categories] = await Promise.all([
    listExpImports(id),
    listAccountTransactions(id, 50),
    countAccountTransactions(id),
    listAccountBalances(id),
    listExpCategories(),
  ]);

  const excluded = excludedCategoryIds(categories);
  const now = currentMonthKey();
  const payrollTxs = await listTransactionsInCategories([...excluded], addMonths(now, -5), now, id);
  const payrollByMonth = new Map<string, { count: number; amount: number }>();
  for (const t of payrollTxs) {
    const m = monthKeyOf(t.tx_date);
    const cur = payrollByMonth.get(m) ?? { count: 0, amount: 0 };
    cur.count++;
    cur.amount += t.direction === "expense" ? t.amount : -t.amount;
    payrollByMonth.set(m, cur);
  }

  const pinned = account.parser_kind ? getParser(account.parser_kind) : null;
  const accept = pinned
    ? pinned.accepts.map((e) => `.${e}`).join(",")
    : listParsers().flatMap((p) => p.accepts).map((e) => `.${e}`).join(",");
  const hint = pinned
    ? `Парсер: ${pinned.label}`
    : "Парсер выбирается по расширению файла: CSV, XLSX или PDF с текстовым слоем";

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Link
          href="/expenses/accounts"
          className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground inline-block"
        >
          ← Счета
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl text-primary tracking-wider">{account.name}</h1>
            <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-muted-foreground mt-1">
              {ACCOUNT_KIND_LABEL[account.kind]}
              {account.bank ? ` · ${account.bank}` : ""} · {(account.legal_entity ? LEGAL_ENTITY_LABEL[account.legal_entity] : "без юрлица")} · {account.currency}
            </p>
          </div>
          <SettingsNav />
        </div>
      </header>

      <section className="rounded-md border bg-card p-5 space-y-3">
        <h2 className="font-display text-xl tracking-wide">Загрузить выписку</h2>
        <UploadStatementForm accountId={account.id} accept={accept} hint={hint} />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl tracking-wide">История импортов</h2>
        {imports.length === 0 ? (
          <p className="text-sm text-muted-foreground">Импортов ещё не было.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Когда</TableHead>
                <TableHead>Файл</TableHead>
                <TableHead>Период</TableHead>
                <TableHead className="text-right">Строк</TableHead>
                <TableHead className="text-right">Сохранено</TableHead>
                <TableHead className="text-right">Дублей</TableHead>
                <TableHead>Остаток</TableHead>
                <TableHead>Кто</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {imports.map((imp) => (
                <TableRow key={imp.id}>
                  <TableCell className="whitespace-nowrap">{fmtDate(imp.created_at)}</TableCell>
                  <TableCell>
                    <Link href={`/expenses/imports/${imp.id}`} className="hover:text-primary">
                      {imp.file_name}
                    </Link>{" "}
                    {imp.status === "preview" ? <Badge variant="outline">превью</Badge> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {fmtDate(imp.period_from)} → {fmtDate(imp.period_to)}
                  </TableCell>
                  <TableCell className="text-right">{imp.row_count}</TableCell>
                  <TableCell className="text-right">{imp.status === "committed" ? imp.inserted_count : "—"}</TableCell>
                  <TableCell className="text-right">{imp.duplicate_count}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {imp.closing_balance == null ? "—" : fmtAmount(imp.closing_balance, account.currency)}
                    {imp.closing_balance_source === "manual" ? <span className="text-xs text-muted-foreground"> (вручную)</span> : null}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{imp.imported_by ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    {imp.storage_path ? (
                      <a href={`/expenses/imports/${imp.id}/file`} className="text-xs hover:text-primary">
                        скачать
                      </a>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {balances.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-xl tracking-wide">Остатки на конец месяца</h2>
          <div className="flex flex-wrap gap-2">
            {balances.map((b) => (
              <div key={b.month} className="rounded border bg-card px-3 py-2 text-sm">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {b.month.slice(0, 7)}
                  {b.source === "manual" ? " · вручную" : ""}
                </div>
                {fmtAmount(b.balance, account.currency)}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {payrollTxs.length > 0 ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-xl tracking-wide">
              ФОТ по выписке <span className="text-muted-foreground text-base">· не в расходах, 6 мес</span>
            </h2>
            <Link href="/expenses/payroll" className="text-xs text-muted-foreground hover:text-primary">
              Ввод ФОТ вручную →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {[...payrollByMonth.entries()].map(([m, v]) => (
              <Link key={m} href={`/expenses/payroll?m=${m}`} className="rounded border bg-card px-3 py-2 text-sm hover:border-primary/60">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {shortMonthLabel(m)} · {v.count}
                </div>
                {fmtAmount(v.amount, account.currency)}
              </Link>
            ))}
          </div>
          <TxList
            rows={payrollTxs.map((tx) => ({ tx }))}
            categories={categoryOptions(categories)}
            accountName={new Map([[account.id, account.name]])}
          />
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl tracking-wide">
            Транзакции <span className="text-muted-foreground text-base">· {txCount}</span>
          </h2>
          <ManualTransactionDialog
            accounts={[{ id: account.id, name: account.name, currency: account.currency }]}
            categories={categoryOptions(categories)}
          />
        </div>
        {transactions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Транзакций пока нет.</p>
        ) : (
          <TxList
            rows={transactions.map((tx) => ({ tx }))}
            categories={categoryOptions(categories)}
            accountName={new Map([[account.id, account.name]])}
          />
        )}
        {txCount > transactions.length ? (
          <p className="text-xs text-muted-foreground">Показаны последние {transactions.length}. Все — во вкладке{" "}
            <Link href={`/expenses/transactions?view=all&account=${account.id}`} className="underline">Транзакции · Все</Link>.</p>
        ) : null}
      </section>
    </div>
  );
}
