"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import type { CategoryOption } from "@/lib/expenses/categories";
import { ManualTransactionDialog, type ManualAccountOption } from "./manual-transaction-dialog";
import { UploadStatementDialog } from "./upload-statement-dialog";

const TABS: Array<{ href: string; label: string }> = [
  { href: "/expenses/dashboard", label: "Дашборд" },
  { href: "/expenses/transactions", label: "К разбору" },
  { href: "/expenses/balances", label: "Балансы" },
  { href: "/expenses/payroll", label: "ФОТ" },
  { href: "/expenses/amortization", label: "Амортизация" },
  { href: "/expenses/forecast", label: "Прогноз" },
];

export const SETTINGS_PATHS = [
  "/expenses/accounts",
  "/expenses/imports",
  "/expenses/categories",
  "/expenses/rules",
  "/expenses/fx",
  "/expenses/staff",
];

const tabClass = (active: boolean) =>
  `px-3 py-1.5 rounded border transition ${active ? "border-primary/60 text-primary" : "border-border hover:border-primary/60 hover:text-primary"}`;

/** Module top bar: main tabs, statement upload, settings gear. */
export function ExpensesNav({
  uncategorized,
  accounts,
  manualAccounts,
  categories,
}: {
  uncategorized: number;
  accounts: Array<{ id: string; name: string; parser_accepts: string }>;
  manualAccounts: ManualAccountOption[];
  categories: CategoryOption[];
}) {
  const pathname = usePathname();
  const inSettings = SETTINGS_PATHS.some((p) => pathname.startsWith(p));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
      <nav className="flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em]">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={tabClass(pathname.startsWith(t.href))}>
            {t.label}
            {t.href === "/expenses/transactions" && uncategorized > 0 ? (
              <span className="ml-1.5 rounded bg-warn/20 px-1.5 text-warn">{uncategorized}</span>
            ) : null}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        <ManualTransactionDialog accounts={manualAccounts} categories={categories} label="+ Операция" />
        <UploadStatementDialog accounts={accounts} />
        <Link
          href="/expenses/accounts"
          title="Настройки: счета, категории, правила, курсы, штат"
          className={`inline-flex size-8 items-center justify-center rounded border transition ${inSettings ? "border-primary/60 text-primary" : "border-border hover:border-primary/60 hover:text-primary"}`}
        >
          <Settings className="size-4" />
        </Link>
      </div>
    </div>
  );
}
