"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reportActionError } from "@/lib/client-errors";
import { clearTransactionSplits, setTransactionSplits } from "@/app/(protected)/expenses/_actions";
import type { CategoryOption } from "@/lib/expenses/categories";
import { SELECT_CLASS } from "./field";

type Row = { category_id: string; percent: string };

export function SplitDialog({
  transactionId,
  description,
  categories,
  initial,
  open,
  onOpenChange,
}: {
  transactionId: string;
  description: string;
  categories: CategoryOption[];
  initial: Array<{ category_id: string; share: number }>;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [rows, setRows] = useState<Row[]>(
    initial.length >= 2
      ? initial.map((s) => ({ category_id: s.category_id, percent: String(Math.round(s.share * 10000) / 100) }))
      : [
          { category_id: categories[0]?.id ?? "", percent: "50" },
          { category_id: categories[1]?.id ?? categories[0]?.id ?? "", percent: "50" },
        ],
  );
  const [pending, setPending] = useState(false);
  const sum = rows.reduce((s, r) => s + (Number(r.percent.replace(",", ".")) || 0), 0);

  const save = async () => {
    setPending(true);
    try {
      await setTransactionSplits(
        transactionId,
        rows.map((r) => ({ category_id: r.category_id, percent: r.percent })),
      );
      onOpenChange(false);
    } catch (err) {
      reportActionError(err, "Не сохранилось");
    } finally {
      setPending(false);
    }
  };
  const clear = async () => {
    setPending(true);
    try {
      await clearTransactionSplits(transactionId);
      onOpenChange(false);
    } catch (err) {
      reportActionError(err, "Не удалилось");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl tracking-wide">Разделить по категориям</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground truncate" title={description}>{description}</p>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                className={`${SELECT_CLASS} flex-1`}
                value={r.category_id}
                onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, category_id: e.target.value } : x)))}
              >
                {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <Input
                type="text"
                inputMode="decimal"
                value={r.percent}
                onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))}
                className="w-20 text-right"
              />
              <span className="text-sm text-muted-foreground">%</span>
              <Button type="button" variant="ghost" size="sm" disabled={rows.length <= 2} onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</Button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" disabled={rows.length >= 10} onClick={() => setRows([...rows, { category_id: categories[0]?.id ?? "", percent: "0" }])}>
              + строка
            </Button>
            <span className={`text-sm font-mono ${Math.abs(sum - 100) < 0.01 ? "text-good" : "text-warn"}`}>итого {Math.round(sum * 100) / 100}%</span>
          </div>
        </div>
        <DialogFooter className="sm:justify-between">
          {initial.length >= 2 ? <Button type="button" variant="ghost" className="text-destructive" disabled={pending} onClick={clear}>Убрать сплит</Button> : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Отмена</Button>
            <Button type="button" disabled={pending || Math.abs(sum - 100) >= 0.01} onClick={save}>Сохранить</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
