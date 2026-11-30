"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: Array<{ href: string; label: string; also?: string }> = [
  { href: "/expenses/accounts", label: "Счета", also: "/expenses/imports" },
  { href: "/expenses/categories", label: "Категории" },
  { href: "/expenses/rules", label: "Правила" },
  { href: "/expenses/fx", label: "Курсы" },
  { href: "/expenses/staff", label: "Штат" },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em]">
      <span className="mr-2 text-muted-foreground">Настройки</span>
      {ITEMS.map((it) => {
        const active = pathname.startsWith(it.href) || (it.also ? pathname.startsWith(it.also) : false);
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
