"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEGAL_ENTITY_LABEL, LegalEntity } from "@/lib/schemas";
import { SELECT_CLASS } from "./field";

export type DashQuery = {
  from: string;
  to: string;
  entity?: string;
  account?: string;
  mode: "cash" | "amortized";
};

export function DashboardFilters({
  query,
  accounts,
}: {
  query: DashQuery;
  accounts: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const label = "text-[10px] uppercase tracking-widest text-muted-foreground";
  const go = (patch: Partial<DashQuery>) => {
    const next = { ...query, ...patch };
    const sp = new URLSearchParams();
    sp.set("from", next.from);
    sp.set("to", next.to);
    if (next.entity) sp.set("entity", next.entity);
    if (next.account) sp.set("account", next.account);
    sp.set("mode", next.mode);
    router.push(`/expenses/dashboard?${sp}`);
  };
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-md border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        go({
          from: String(fd.get("from") || query.from),
          to: String(fd.get("to") || query.to),
          entity: String(fd.get("entity") || ""),
          account: String(fd.get("account") || ""),
        });
      }}
    >
      <div className="space-y-1">
        <div className={label}>С месяца</div>
        <Input type="month" name="from" defaultValue={query.from} className="w-40" />
      </div>
      <div className="space-y-1">
        <div className={label}>По месяц</div>
        <Input type="month" name="to" defaultValue={query.to} className="w-40" />
      </div>
      <div className="space-y-1">
        <div className={label}>Юрлицо</div>
        <select name="entity" defaultValue={query.entity ?? ""} className={`${SELECT_CLASS} w-48`}>
          <option value="">все</option>
          {LegalEntity.options.map((e) => <option key={e} value={e}>{LEGAL_ENTITY_LABEL[e]}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <div className={label}>Счёт</div>
        <select name="account" defaultValue={query.account ?? ""} className={`${SELECT_CLASS} w-48`}>
          <option value="">все</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <Button type="submit" size="sm">Показать</Button>
      <div className="ml-auto flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em]">
        <button
          type="button"
          onClick={() => go({ mode: "amortized" })}
          className={`px-3 py-1.5 rounded border transition ${query.mode === "amortized" ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}
        >
          С амортизацией
        </button>
        <button
          type="button"
          onClick={() => go({ mode: "cash" })}
          className={`px-3 py-1.5 rounded border transition ${query.mode === "cash" ? "border-primary/60 text-primary" : "border-border hover:border-primary/60"}`}
        >
          По факту оплаты
        </button>
      </div>
    </form>
  );
}
