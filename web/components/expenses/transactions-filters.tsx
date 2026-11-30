"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEGAL_ENTITY_LABEL, LegalEntity } from "@/lib/schemas";
import type { CategoryOption } from "@/lib/expenses/categories";
import { SELECT_CLASS } from "./field";

export type TxQuery = {
  from?: string;
  to?: string;
  entity?: string;
  account?: string;
  category?: string;
  uncat?: string;
  internal?: string;
  q?: string;
};

export function TransactionsFilters({
  query,
  accounts,
  categories,
}: {
  query: TxQuery;
  accounts: Array<{ id: string; name: string }>;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const label = "text-[10px] uppercase tracking-widest text-muted-foreground";
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-md border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const sp = new URLSearchParams();
        for (const [k, v] of fd.entries()) {
          const s = String(v).trim();
          if (s) sp.set(k, s);
        }
        router.push(`/expenses/transactions${sp.size ? `?${sp}` : ""}`);
      }}
    >
      <div className="space-y-1">
        <div className={label}>С</div>
        <Input type="date" name="from" defaultValue={query.from ?? ""} className="w-36" />
      </div>
      <div className="space-y-1">
        <div className={label}>По</div>
        <Input type="date" name="to" defaultValue={query.to ?? ""} className="w-36" />
      </div>
      <div className="space-y-1">
        <div className={label}>Юрлицо</div>
        <select name="entity" defaultValue={query.entity ?? ""} className={`${SELECT_CLASS} w-44`}>
          <option value="">все</option>
          {LegalEntity.options.map((e) => <option key={e} value={e}>{LEGAL_ENTITY_LABEL[e]}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <div className={label}>Счёт</div>
        <select name="account" defaultValue={query.account ?? ""} className={`${SELECT_CLASS} w-44`}>
          <option value="">все</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <div className={label}>Категория</div>
        <select name="category" defaultValue={query.category ?? ""} className={`${SELECT_CLASS} w-48`}>
          <option value="">все</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <div className={label}>Внутренние</div>
        <select name="internal" defaultValue={query.internal ?? ""} className={`${SELECT_CLASS} w-32`}>
          <option value="">показывать</option>
          <option value="exclude">скрыть</option>
          <option value="only">только они</option>
        </select>
      </div>
      <div className="space-y-1">
        <div className={label}>Поиск</div>
        <Input name="q" defaultValue={query.q ?? ""} placeholder="описание, контрагент, комментарий" className="w-64" />
      </div>
      <label className="flex items-center gap-2 text-sm h-8">
        <input type="checkbox" name="uncat" value="1" defaultChecked={query.uncat === "1"} className="size-4" />
        только без категории
      </label>
      <Button type="submit" size="sm">Показать</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => router.push("/expenses/transactions")}>Сбросить</Button>
    </form>
  );
}
