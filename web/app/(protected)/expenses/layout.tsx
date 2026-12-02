import { requireAdmin } from "@/lib/auth";
import { ExpensesNav } from "@/components/expenses/expenses-nav";
import { countUncategorized, listExpAccounts, listExpCategories } from "@/lib/data/expenses";
import { categoryOptions } from "@/lib/expenses/categories";
import { getParser, listParsers } from "@/lib/expenses/parsers";

/**
 * Expenses is admin-only, like Invoices: the segment layout gates every
 * /expenses route on the server, so hiding the nav link is not the only
 * barrier. It also renders the module's top bar (tabs, upload, settings).
 */
export default async function ExpensesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  const [accounts, uncategorized, categories] = await Promise.all([
    listExpAccounts(),
    countUncategorized(),
    listExpCategories(),
  ]);
  const manualAccounts = accounts
    .filter((a) => a.is_active !== false)
    .map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const anyFormat = listParsers().flatMap((p) => p.accepts).map((e) => `.${e}`).join(",");
  const uploadable = accounts
    .filter((a) => a.is_active !== false && a.kind !== "cash" && a.kind !== "crypto")
    .map((a) => {
      const pinned = a.parser_kind ? getParser(a.parser_kind) : null;
      return {
        id: a.id,
        name: a.name,
        parser_accepts: pinned ? pinned.accepts.map((e) => `.${e}`).join(",") : anyFormat,
      };
    });
  return (
    <div className="space-y-6">
      <ExpensesNav
        uncategorized={uncategorized}
        accounts={uploadable}
        manualAccounts={manualAccounts}
        categories={categoryOptions(categories)}
      />
      {children}
    </div>
  );
}
