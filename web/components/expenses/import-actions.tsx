"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reportActionError } from "@/lib/client-errors";
import {
  cancelImport,
  commitImport,
  setImportClosingBalance,
} from "@/app/(protected)/expenses/_actions";

export function ImportActions({
  importId,
  freshCount,
}: {
  importId: string;
  freshCount: number;
}) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<void>, prefix: string) =>
    start(async () => {
      try {
        await fn();
      } catch (err) {
        reportActionError(err, prefix);
      }
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        disabled={pending}
        onClick={() => run(() => commitImport(importId), "Не сохранилось")}
      >
        Подтвердить — сохранить {freshCount}
      </Button>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          if (!confirm("Отменить импорт? Файл и превью будут удалены.")) return;
          run(() => cancelImport(importId), "Не отменилось");
        }}
      >
        Отменить
      </Button>
    </div>
  );
}

export function ClosingBalanceForm({
  importId,
  value,
  currency,
}: {
  importId: string;
  value: number | null;
  currency: string;
}) {
  const [pending, start] = useTransition();
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          try {
            await setImportClosingBalance(importId, fd);
          } catch (err) {
            reportActionError(err, "Не сохранилось");
          }
        });
      }}
    >
      <div className="space-y-1.5">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">
          Остаток на конец периода, {currency}
        </div>
        <Input
          name="closing_balance"
          type="text"
          inputMode="decimal"
          defaultValue={value === null ? "" : String(value)}
          placeholder="0.00"
          className="w-40"
          disabled={pending}
        />
      </div>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        Сохранить вручную
      </Button>
    </form>
  );
}
