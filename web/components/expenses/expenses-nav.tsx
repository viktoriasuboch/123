"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: Array<{ href: string; label: string }> = [
  { href: "/expenses", label: "Обзор" },
  { href: "/expenses/dashboard", label: "Дашборд" },
  { href: "/expenses/transactions", label: "Транзакции" },
  { href: "/expenses/accounts", label: "Счета" },
  { href: "/expenses/categories", label: "Категории" },
  { href: "/expenses/rules", label: "Правила" },
  { href: "/expenses/fx", label: "Курсы" },
  { href: "/expenses/balances", label: "Балансы" },
  { href: "/expenses/staff", label: "Штат" },
  { href: "/expenses/forecast", label: "Прогноз" },
];

export function ExpensesNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em]">
      {ITEMS.map((it) => {
        const active = it.href === "/expenses" ? pathname === it.href : pathname.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`px-3 py-1.5 rounded border transition ${active ? "border-primary/60 text-primary" : "border-border hover:border-primary/60 hover:text-primary"}`}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
