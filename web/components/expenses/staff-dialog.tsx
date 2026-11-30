"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { reportActionError } from "@/lib/client-errors";
import { createExpStaff, deleteExpStaff, updateExpStaff } from "@/app/(protected)/expenses/_actions";
import { Currency, LEGAL_ENTITY_LABEL, LegalEntity, type ExpStaff } from "@/lib/schemas";
import { FieldLabel, SelectField, TextField } from "./field";

export function StaffDialog({ person, trigger }: { person?: ExpStaff; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const isEdit = !!person;
  const submit = async (fd: FormData) => {
    try {
      if (isEdit && person) await updateExpStaff(person.id, fd);
      else await createExpStaff(fd);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не сохранилось");
    }
  };
  const remove = async () => {
    if (!person || !confirm(`Удалить ${person.person_name} из штата?`)) return;
    try {
      await deleteExpStaff(person.id);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не удалилось");
    }
  };
  return (
    <>
      <span onClick={() => setOpen(true)} className="inline-flex">{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">{isEdit ? "Сотрудник" : "Новый сотрудник"}</DialogTitle>
          </DialogHeader>
          <form action={submit} className="space-y-4">
            <TextField name="person_name" label="Имя" required defaultValue={person?.person_name} />
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                name="employment_type"
                label="Тип"
                defaultValue={person?.employment_type ?? "staff"}
                options={[{ value: "staff", label: "Штат" }, { value: "freelancer", label: "Фрилансер" }]}
              />
              <SelectField
                name="legal_entity"
                label="Юрлицо"
                defaultValue={person?.legal_entity ?? "interexy_us"}
                options={LegalEntity.options.map((e) => ({ value: e, label: LEGAL_ENTITY_LABEL[e] }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TextField name="gross_monthly" label="Gross в месяц" required inputMode="decimal" defaultValue={person ? String(person.gross_monthly) : ""} />
              <SelectField name="currency" label="Валюта" defaultValue={person?.currency ?? "USD"} options={Currency.options.map((c) => ({ value: c, label: c }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TextField name="start_date" label="Дата начала" type="date" required defaultValue={person?.start_date} />
              <TextField name="end_date" label="Дата увольнения" type="date" defaultValue={person?.end_date ?? ""} />
            </div>
            <TextField name="dev_name" label="Имя в реестре разработчиков" defaultValue={person?.dev_name ?? ""} placeholder="если это разработчик из Projects" />
            <div className="space-y-1.5">
              <FieldLabel htmlFor="notes">Заметки</FieldLabel>
              <Textarea id="notes" name="notes" rows={2} defaultValue={person?.notes ?? ""} />
            </div>
            <DialogFooter className="sm:justify-between">
              {isEdit ? <Button type="button" variant="ghost" className="text-destructive" onClick={remove}>Удалить</Button> : <span />}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Отмена</Button>
                <Button type="submit">{isEdit ? "Сохранить" : "Добавить"}</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
