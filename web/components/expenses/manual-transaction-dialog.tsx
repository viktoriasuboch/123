"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { reportActionError } from "@/lib/client-errors";
import { createManualTransaction } from "@/app/(protected)/expenses/_actions";
import { FieldLabel, SelectField, TextField } from "./field";

const today = () => new Date().toISOString().slice(0, 10);

export function ManualTransactionDialog({
  accountId,
  currency,
}: {
  accountId: string;
  currency: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        + Транзакция вручную
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">
              Транзакция вручную
            </DialogTitle>
          </DialogHeader>
          <form
            action={async (fd) => {
              try {
                await createManualTransaction(fd);
                setOpen(false);
              } catch (err) {
                reportActionError(err, "Не сохранилось");
              }
            }}
            className="space-y-4"
          >
            <input type="hidden" name="account_id" value={accountId} />
            <div className="grid grid-cols-2 gap-3">
              <TextField name="tx_date" label="Дата" type="date" required defaultValue={today()} />
              <TextField name="amount" label={`Сумма, ${currency}`} required inputMode="decimal" placeholder="0.00" />
            </div>
            <SelectField
              name="direction"
              label="Направление"
              defaultValue="expense"
              options={[
                { value: "expense", label: "Расход" },
                { value: "income", label: "Поступление" },
              ]}
            />
            <TextField name="description" label="Описание" required />
            <TextField name="counterparty" label="Контрагент" />
            <div className="space-y-1.5">
              <FieldLabel htmlFor="comment">Комментарий</FieldLabel>
              <Textarea id="comment" name="comment" rows={2} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="is_internal_transfer" value="true" className="size-4" />
              Внутренний перевод между своими счетами
            </label>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Отмена
              </Button>
              <Button type="submit">Сохранить</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
