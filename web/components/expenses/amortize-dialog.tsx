"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reportActionError } from "@/lib/client-errors";
import { setTransactionAmortization } from "@/app/(protected)/expenses/_actions";
import { fmtAmount } from "@/lib/expenses/format";
import { addMonths, shortMonthLabel } from "@/lib/expenses/months";

const QUICK = [4, 12] as const;

export function AmortizeDialog({
  transactionId,
  description,
  amount,
  currency,
  paidMonth,
  current,
  suggested,
  open,
  onOpenChange,
}: {
  transactionId: string;
  description: string;
  amount: number;
  currency: string;
  paidMonth: string;
  current: { months: number; from: string } | null;
  suggested: number | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [months, setMonths] = useState<string>(String(current?.months ?? suggested ?? 12));
  const [from, setFrom] = useState<string>(current?.from ?? paidMonth);
  const [pending, setPending] = useState(false);
  const n = Number(months);
  const valid = Number.isInteger(n) && n >= 1 && n <= 120 && /^\d{4}-\d{2}$/.test(from);
  const per = valid ? Math.round((amount / n) * 100) / 100 : 0;
  const last = valid ? Math.round((amount - per * (n - 1)) * 100) / 100 : 0;

  const save = async (value: number | null) => {
    setPending(true);
    try {
      await setTransactionAmortization(transactionId, value, value === null ? null : from);
      onOpenChange(false);
    } catch (err) {
      reportActionError(err, "Не сохранилось");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl tracking-wide">Разнести по месяцам</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground truncate" title={description}>
          {description} · {fmtAmount(amount, currency)} · оплачено {shortMonthLabel(paidMonth)}
        </p>
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            {QUICK.map((q) => (
              <Button key={q} type="button" size="sm" variant={n === q ? "default" : "outline"} onClick={() => setMonths(String(q))}>
                {q} мес
              </Button>
            ))}
            {suggested && !QUICK.includes(suggested as 4 | 12) ? (
              <Button type="button" size="sm" variant={n === suggested ? "default" : "outline"} onClick={() => setMonths(String(suggested))}>
                {suggested} мес (категория)
              </Button>
            ) : null}
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Своё число</div>
              <Input type="text" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} className="w-20" />
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">С месяца</div>
              <Input type="month" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            </div>
          </div>
          {valid ? (
            <div className="rounded border bg-muted/30 p-2 text-xs">
              <div>
                {n} × {fmtAmount(per, currency)}
                {last !== per ? <> (последний {fmtAmount(last, currency)})</> : null} · {shortMonthLabel(from)} — {shortMonthLabel(addMonths(from, n - 1))}
              </div>
              <div className="text-muted-foreground mt-1">
                В USD каждая часть считается по курсу месяца оплаты ({shortMonthLabel(paidMonth)}). В режиме «по факту оплаты» сумма остаётся в месяце оплаты.
              </div>
            </div>
          ) : (
            <div className="text-xs text-warn">Срок от 1 до 120 месяцев и месяц начала.</div>
          )}
        </div>
        <DialogFooter className="sm:justify-between">
          {current ? (
            <Button type="button" variant="ghost" className="text-destructive" disabled={pending} onClick={() => save(null)}>
              Снять разноску
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Отмена</Button>
            <Button type="button" disabled={pending || !valid} onClick={() => save(n)}>Сохранить</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
