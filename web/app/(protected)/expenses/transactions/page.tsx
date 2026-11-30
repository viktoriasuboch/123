import Link from "next/link";
import { ReapplyRulesButton } from "@/components/expenses/rule-buttons";
import { TxBulkBar, TxSelectionProvider } from "@/components/expenses/tx-bulk";
import { TxList } from "@/components/expenses/tx-list";
import { SELECT_CLASS } from "@/components/expenses/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { countUncategorized, listExpAccounts, listExpCategories, listExpTransactions } from "@/lib/data/expenses";
import { categoryOptions } from "@/lib/expenses/categories";

export const dynamic = "force-dynamic";

type SP = Promise<{ view?: string; q?: string; account?: string; from?: string; to?: string }>;

const LIMIT = 500;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

export default async function TransactionsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const view = sp.view === "all" ? "all" : "review";
  const q = sp.q?.trim() || undefined;
  const account = UUID.test(sp.account ?? "") ? sp.account : undefined;
  const from = ISO.test(sp.from ?? "") ? sp.from : undefined;
  const to = ISO.test(sp.to ?? "") ? sp.to : undefined;

  const [accounts, categories, uncategorized, transactions] = await Promise.all([
    listExpAccounts(),
    listExpCategories(),
    countUncategorized(),
    listExpTransactions({ q, account, from, to, uncategorized: view === "review", limit: LIMIT }),
  ]);
  const rows = (view === "review" ? transactions.filter((t) => t.direction === "expense") : transactions).map((tx) => ({ tx }));
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const catOptions = categoryOptions(categories);
  const tab = (v: "review" | "all", label: string) => (
    <Link
      href={v === "all" ? "/expenses/transactions?view=all" : "/expenses/transactions"}
      className={`px-3 py-1.5 rounded border transition ${view === v ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-3xl text-primary tracking-wide">
            {view === "review" ? "Транзакции к разбору" : "Все транзакции"}
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            {view === "review"
              ? "Расходы из выписок, которым правила не нашли категорию. Отметь галочками и назначь категорию пачкой, или открой ✎ и поставь «Запомнить» — тогда похожие дальше будут разноситься сами."
              : "Все операции по счетам. Категорию и комментарий меняй через ✎."}
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em]">
          {tab("review", `К разбору · ${uncategorized}`)}
          {tab("all", "Все")}
          {view === "review" ? <ReapplyRulesButton /> : null}
        </div>
      </header>

      <form method="get" className="flex flex-wrap items-end gap-3">
        {view === "all" ? <input type="hidden" name="view" value="all" /> : null}
        <Input name="q" defaultValue={q ?? ""} placeholder="Поиск: описание, контрагент, комментарий" className="w-80" />
        <select name="account" defaultValue={account ?? ""} className={`${SELECT_CLASS} w-48`}>
          <option value="">все счета</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <Input type="date" name="from" defaultValue={from ?? ""} className="w-36" title="С" />
        <Input type="date" name="to" defaultValue={to ?? ""} className="w-36" title="По" />
        <Button type="submit" size="sm" variant="outline">Найти</Button>
        {q || account || from || to ? (
          <Link href={view === "all" ? "/expenses/transactions?view=all" : "/expenses/transactions"} className="text-xs text-muted-foreground underline">
            сбросить
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <p className="rounded-md border bg-card p-6 text-sm text-muted-foreground">
          {view === "review" ? "Разбирать нечего — у всех расходов есть категория." : "Ничего не найдено."}
        </p>
      ) : (
        <TxSelectionProvider>
          <TxBulkBar categories={catOptions} />
          <TxList rows={rows} categories={catOptions} accountName={accountName} selectable />
          {transactions.length >= LIMIT ? (
            <p className="text-xs text-muted-foreground">Показаны первые {LIMIT}. Сузь поиск или период.</p>
          ) : null}
        </TxSelectionProvider>
      )}
    </div>
  );
}
