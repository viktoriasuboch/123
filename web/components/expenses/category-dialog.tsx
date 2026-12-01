"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reportActionError } from "@/lib/client-errors";
import { createExpCategory, deleteExpCategory, updateExpCategory } from "@/app/(protected)/expenses/_actions";
import type { ExpCategory } from "@/lib/schemas";
import { SelectField, TextField } from "./field";

export function CategoryDialog({
  category,
  parents,
  defaultParentId,
  trigger,
}: {
  category?: ExpCategory;
  parents: Array<{ id: string; name: string }>;
  defaultParentId?: string | null;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isEdit = !!category;
  const submit = async (fd: FormData) => {
    try {
      if (isEdit && category) await updateExpCategory(category.id, fd);
      else await createExpCategory(fd);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не сохранилось");
    }
  };
  const remove = async () => {
    if (!category || !confirm(`Удалить категорию «${category.name}»?`)) return;
    try {
      await deleteExpCategory(category.id);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не удалилось");
    }
  };
  return (
    <>
      <span onClick={() => setOpen(true)} className="inline-flex">{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">
              {isEdit ? "Категория" : defaultParentId ? "Новая подкатегория" : "Новая категория"}
            </DialogTitle>
          </DialogHeader>
          <form action={submit} className="space-y-4">
            <TextField name="name" label="Название" required defaultValue={category?.name} />
            <SelectField
              name="parent_id"
              label="Родитель"
              defaultValue={category?.parent_id ?? defaultParentId ?? ""}
              allowEmpty="— верхний уровень —"
              options={parents.filter((p) => p.id !== category?.id).map((p) => ({ value: p.id, label: p.name }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField name="sort_order" label="Порядок" defaultValue={String(category?.sort_order ?? 0)} inputMode="decimal" />
              <TextField name="default_amortize_months" label="Амортизация, мес" defaultValue={category?.default_amortize_months == null ? "" : String(category.default_amortize_months)} inputMode="decimal" placeholder="нет" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="is_payroll" value="true" defaultChecked={category?.is_payroll === true} className="size-4" />
              ФОТ — прогноз берётся из раздела «Штат»
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="excluded_from_expenses" value="true" defaultChecked={category?.excluded_from_expenses === true} className="size-4" />
              Не считать в расходах — операции видны в списках, но не попадают в дашборд и прогноз
            </label>
            <TextField
              name="statement_share"
              label="Доля в расходах для операций из выписок"
              defaultValue={category?.statement_share == null ? "" : String(category.statement_share)}
              placeholder="всё (1); например 34/35"
            />
            {isEdit ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="hidden" name="is_active" value="false" />
                <input type="checkbox" name="is_active" value="true" defaultChecked={category?.is_active !== false} className="size-4" />
                Активна
              </label>
            ) : null}
            <DialogFooter className="sm:justify-between">
              {isEdit ? (
                <Button type="button" variant="ghost" className="text-destructive" onClick={remove}>Удалить</Button>
              ) : <span />}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Отмена</Button>
                <Button type="submit">{isEdit ? "Сохранить" : "Создать"}</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
