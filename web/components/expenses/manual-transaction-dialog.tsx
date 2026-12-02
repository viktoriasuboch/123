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
import type { CategoryOption } from "@/lib/expenses/categories";
import { CategoryPicker } from "./category-picker";
import { FieldLabel, SELECT_CLASS, SelectField, TextField } from "./field";

const today = () => new Date().toISOString().slice(0, 10);

export type ManualAccountOption = { id: string; name: string; currency: string };

/**
 * Manual transaction: cash, crypto, or anything a statement does not show.
 * One account = fixed (account page); a list = the user picks (top bar,
 * category page). The category can be preset.
 */
export function ManualTransactionDialog({
  accounts,
  categories,
  defaultCategoryId,
  label = "+ Транзакция вручную",
  amortize = false,
}: {
  accounts: ManualAccountOption[];
  categories: CategoryOption[];
  defaultCategoryId?: string | null;
  label?: string;
  amortize?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const currency = accounts.find((a) => a.id === accountId)?.currency ?? "";
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {label}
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
            {accounts.length === 1 ? (
              <input type="hidden" name="account_id" value={accountId} />
            ) : (
              <div className="space-y-1.5">
                <FieldLabel htmlFor="account_id">Счёт / источник</FieldLabel>
                <select id="account_id" name="account_id" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={SELECT_CLASS}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                  ))}
                </select>
              </div>
            )}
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
            <CategoryPicker
              categories={categories}
              name="category_id"
              defaultValue={defaultCategoryId ?? ""}
              emptyLabel="— без категории (в «К разбору») —"
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                name="amortize_months"
                label="Разнести на, мес"
                inputMode="decimal"
                defaultValue={amortize ? "12" : ""}
                placeholder="нет"
              />
              <TextField name="amortize_from" label="С месяца" type="month" placeholder="месяц даты" />
            </div>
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
