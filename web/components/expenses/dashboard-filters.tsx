"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { addMonths, currentMonthKey, isMonthKey, shortMonthLabel } from "@/lib/expenses/months";
import { LEGAL_ENTITY_LABEL, LegalEntity } from "@/lib/schemas";
import { SELECT_CLASS } from "./field";

export type DashQuery = {
  from: string;
  to: string;
  entity?: string;
  account?: string;
  mode: "cash" | "amortized";
  month?: string;
};

const PRESETS: Array<{ label: string; months: number | "ytd" }> = [
  { label: "3 мес", months: 3 },
  { label: "6 мес", months: 6 },
  { label: "12 мес", months: 12 },
  { label: "С начала года", months: "ytd" },
];

const seg = (active: boolean) =>
  `px-3 py-1.5 rounded border transition ${active ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`;

/**
 * One filter bar for the dashboard and its category pages: a single month
 * (from = to) or a period, plus entity, account and cash/amortized. `keep`
 * carries the category selection across navigation.
 */
export function DashboardFilters({
  query,
  accounts,
  keep = {},
}: {
  query: DashQuery;
  accounts: Array<{ id: string; name: string }>;
  keep?: Record<string, string>;
}) {
  const router = useRouter();
  const effectiveMonth = query.month ?? (query.from === query.to ? query.from : null);
  const [kind, setKind] = useState<"month" | "period">(effectiveMonth ? "month" : "period");
  const label = "text-[10px] uppercase tracking-widest text-muted-foreground";

  const go = (patch: Partial<Omit<DashQuery, "month">>) => {
    const next = { ...query, ...patch };
    const sp = new URLSearchParams({ from: next.from, to: next.to, mode: next.mode });
    if (next.entity) sp.set("entity", next.entity);
    if (next.account) sp.set("account", next.account);
    for (const [k, v] of Object.entries(keep)) sp.set(k, v);
    router.push(`/expenses/dashboard?${sp}`);
  };
  const keepMonth = () => (query.month ? { from: query.month, to: query.month } : {});
  const pickMonth = (m: string) => isMonthKey(m) && go({ from: m, to: m });
  const month = effectiveMonth ?? query.to;
  const now = currentMonthKey();
  const preset = (p: number | "ytd") => {
    const to = query.to > now ? now : query.to;
    const from = p === "ytd" ? `${to.slice(0, 4)}-01` : addMonths(to, -(p - 1));
    go({ from, to });
  };

  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-md border bg-card p-4">
      <div className="space-y-1">
        <div className={label}>Показать</div>
        <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em]">
          <button
            type="button"
            className={seg(kind === "month")}
            onClick={() => {
              setKind("month");
              if (!effectiveMonth) pickMonth(query.to);
            }}
          >
            Месяц
          </button>
          <button
            type="button"
            className={seg(kind === "period")}
            onClick={() => {
              setKind("period");
              if (query.month) go({});
              else if (query.from === query.to) go({ from: addMonths(query.to, -5) });
            }}
          >
            Период
          </button>
        </div>
      </div>

      {kind === "month" ? (
        <div className="space-y-1">
          <div className={label}>Месяц</div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => pickMonth(addMonths(month, -1))} aria-label="Предыдущий месяц" title="Предыдущий месяц" className="rounded border p-1.5 hover:border-primary/60">
              <ChevronLeft className="size-4" />
            </button>
            <Input key={month} type="month" defaultValue={month} onChange={(e) => pickMonth(e.target.value)} className="w-40" />
            <button type="button" onClick={() => pickMonth(addMonths(month, 1))} aria-label="Следующий месяц" title="Следующий месяц" className="rounded border p-1.5 hover:border-primary/60">
              <ChevronRight className="size-4" />
            </button>
            <span className="ml-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{shortMonthLabel(month)}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <div className={label}>Период</div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              key={`f${query.from}`}
              type="month"
              defaultValue={query.from}
              onChange={(e) => isMonthKey(e.target.value) && go({ from: e.target.value, to: e.target.value > query.to ? e.target.value : query.to })}
              className="w-40"
              title="С месяца"
            />
            <span className="text-muted-foreground">—</span>
            <Input
              key={`t${query.to}`}
              type="month"
              defaultValue={query.to}
              onChange={(e) => isMonthKey(e.target.value) && go({ to: e.target.value, from: e.target.value < query.from ? e.target.value : query.from })}
              className="w-40"
              title="По месяц"
            />
            <div className="flex flex-wrap gap-1 font-mono text-[10px] uppercase tracking-[0.12em]">
              {PRESETS.map((p) => (
                <button key={p.label} type="button" onClick={() => preset(p.months)} className="px-2 py-1 rounded border border-border hover:border-primary/60">
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-1">
        <div className={label}>Юрлицо</div>
        <select
          value={query.entity ?? ""}
          onChange={(e) => go({ ...keepMonth(), entity: e.target.value || undefined, account: undefined })}
          className={`${SELECT_CLASS} w-44`}
        >
          <option value="">все</option>
          {LegalEntity.options.map((e) => <option key={e} value={e}>{LEGAL_ENTITY_LABEL[e]}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <div className={label}>Счёт</div>
        <select
          value={query.account ?? ""}
          onChange={(e) => go({ ...keepMonth(), account: e.target.value || undefined })}
          className={`${SELECT_CLASS} w-44`}
        >
          <option value="">все</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <div className="ml-auto flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em]">
        <button type="button" onClick={() => go({ ...keepMonth(), mode: "amortized" })} className={seg(query.mode === "amortized")}>
          С амортизацией
        </button>
        <button type="button" onClick={() => go({ ...keepMonth(), mode: "cash" })} className={seg(query.mode === "cash")}>
          По факту оплаты
        </button>
      </div>
    </div>
  );
}
