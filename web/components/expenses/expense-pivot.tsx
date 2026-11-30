"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import { fmtMoney } from "@/lib/calc";

export type PivotCell = { value: number; href: string };
export type PivotRowData = {
  key: string;
  label: string;
  href: string;
  cells: PivotCell[];
  total: number;
  warn?: boolean;
  children?: PivotRowData[];
};

const money = (v: number) => (v > 0.005 ? fmtMoney(v) : <span className="text-muted-foreground/40">·</span>);

/**
 * Categories × months in USD. The chevron expands subcategories in place;
 * any category or subcategory name opens its transactions, and every
 * non-empty cell opens that category's month.
 */
export function ExpensePivot({
  monthLabels,
  rows,
  totals,
  grandTotal,
  totalsHrefs,
  grandHref,
}: {
  monthLabels: string[];
  rows: PivotRowData[];
  totals: number[];
  grandTotal: number;
  totalsHrefs: string[];
  grandHref: string;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (k: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const cellLink = (c: PivotCell) =>
    c.value > 0.005 ? (
      <Link href={c.href} className="hover:text-primary hover:underline">{money(c.value)}</Link>
    ) : (
      money(c.value)
    );

  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
            <th className="px-3 py-2 text-left font-medium min-w-56">Категория</th>
            {monthLabels.map((m) => (
              <th key={m} className="px-3 py-2 text-right font-medium whitespace-nowrap">{m}</th>
            ))}
            <th className="px-3 py-2 text-right font-medium">Итого</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={monthLabels.length + 2} className="px-3 py-4 text-muted-foreground">Нет расходов за период.</td></tr>
          ) : null}
          {rows.map((r) => {
            const expandable = (r.children?.length ?? 0) > 0;
            const isOpen = open.has(r.key);
            return (
              <Fragment key={r.key}>
                <tr className={`border-b ${isOpen ? "bg-muted/20" : ""} ${r.warn ? "text-warn" : ""}`}>
                  <td className="px-3 py-2 font-medium">
                    {expandable ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggle(r.key)}
                          title={isOpen ? "Свернуть подкатегории" : "Показать подкатегории"}
                          aria-label={isOpen ? "Свернуть подкатегории" : "Показать подкатегории"}
                          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-primary"
                        >
                          <ChevronRight className={`size-4 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                        </button>
                        <Link href={r.href} title="Все транзакции категории" className="hover:text-primary hover:underline">
                          {r.label}
                        </Link>
                      </span>
                    ) : (
                      <Link href={r.href} className="inline-flex items-center gap-1 pl-5 hover:text-primary">{r.label}</Link>
                    )}
                  </td>
                  {r.cells.map((c, i) => (
                    <td key={i} className="px-3 py-2 text-right font-mono text-xs whitespace-nowrap">{cellLink(c)}</td>
                  ))}
                  <td className="px-3 py-2 text-right font-mono text-xs font-medium whitespace-nowrap">
                    <Link href={r.href} className="hover:text-primary hover:underline">{fmtMoney(r.total)}</Link>
                  </td>
                </tr>
                {isOpen
                  ? r.children!.map((ch) => (
                      <tr key={ch.key} className="border-b bg-muted/10 text-muted-foreground">
                        <td className="py-1.5 pl-11 pr-3">
                          <Link href={ch.href} className="hover:text-primary">{ch.label}</Link>
                        </td>
                        {ch.cells.map((c, i) => (
                          <td key={i} className="px-3 py-1.5 text-right font-mono text-xs whitespace-nowrap">{cellLink(c)}</td>
                        ))}
                        <td className="px-3 py-1.5 text-right font-mono text-xs whitespace-nowrap">
                          <Link href={ch.href} className="hover:text-primary hover:underline">{fmtMoney(ch.total)}</Link>
                        </td>
                      </tr>
                    ))
                  : null}
              </Fragment>
            );
          })}
          <tr className="bg-muted/30 font-medium">
            <td className="px-3 py-2">Итого</td>
            {totals.map((v, i) => (
              <td key={i} className="px-3 py-2 text-right font-mono text-xs whitespace-nowrap">
                {v > 0.005 ? <Link href={totalsHrefs[i]} className="hover:text-primary hover:underline">{fmtMoney(v)}</Link> : money(v)}
              </td>
            ))}
            <td className="px-3 py-2 text-right font-mono text-xs whitespace-nowrap">
              <Link href={grandHref} className="hover:text-primary hover:underline">{fmtMoney(grandTotal)}</Link>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
