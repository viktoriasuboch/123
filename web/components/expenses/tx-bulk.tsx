"use client";

import { createContext, useContext, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reportActionError } from "@/lib/client-errors";
import { setTransactionsCategory } from "@/app/(protected)/expenses/_actions";
import type { CategoryOption } from "@/lib/expenses/categories";
import { SELECT_CLASS } from "./field";

type Selection = {
  selected: Set<string>;
  toggle: (id: string, on: boolean) => void;
  setAll: (ids: string[], on: boolean) => void;
  clear: () => void;
};

const Ctx = createContext<Selection | null>(null);

function useSelection(): Selection {
  const s = useContext(Ctx);
  if (!s) throw new Error("TxSelectionProvider is missing");
  return s;
}

export function TxSelectionProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const value: Selection = {
    selected,
    toggle: (id, on) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    setAll: (ids, on) =>
      setSelected((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          if (on) next.add(id);
          else next.delete(id);
        }
        return next;
      }),
    clear: () => setSelected(new Set()),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function TxSelectBox({ id, disabled }: { id: string; disabled?: boolean }) {
  const { selected, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      className="size-4"
      aria-label="Выбрать транзакцию"
      disabled={disabled}
      title={disabled ? "Внутренний перевод — без категории" : undefined}
      checked={selected.has(id)}
      onChange={(e) => toggle(id, e.target.checked)}
    />
  );
}

export function TxSelectAll({ ids }: { ids: string[] }) {
  const { selected, setAll } = useSelection();
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  const some = !all && ids.some((id) => selected.has(id));
  return (
    <input
      type="checkbox"
      className="size-4"
      aria-label="Выбрать все на странице"
      title="Выбрать все на странице"
      checked={all}
      ref={(el) => {
        if (el) el.indeterminate = some;
      }}
      onChange={(e) => setAll(ids, e.target.checked)}
    />
  );
}

export function TxBulkBar({ categories }: { categories: CategoryOption[] }) {
  const { selected, clear } = useSelection();
  const [categoryId, setCategoryId] = useState<string>("");
  const [pending, start] = useTransition();
  if (selected.size === 0) return null;
  const apply = () =>
    start(async () => {
      try {
        const n = await setTransactionsCategory([...selected], categoryId || null);
        toast.success(categoryId ? `Категория назначена: ${n}` : `Категория снята: ${n}`);
        clear();
      } catch (err) {
        reportActionError(err, "Не сохранилось");
      }
    });
  return (
    <div className="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-md border border-primary/50 bg-card p-3 shadow-lg">
      <span className="font-mono text-[11px] uppercase tracking-[0.12em]">Выбрано: {selected.size}</span>
      <select
        className={`${SELECT_CLASS} w-72`}
        value={categoryId}
        disabled={pending}
        onChange={(e) => setCategoryId(e.target.value)}
      >
        <option value="">— без категории —</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>{c.label}</option>
        ))}
      </select>
      <Button size="sm" disabled={pending} onClick={apply}>
        {pending ? "Сохраняю…" : "Назначить выбранным"}
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={clear}>
        Снять выбор
      </Button>
    </div>
  );
}
