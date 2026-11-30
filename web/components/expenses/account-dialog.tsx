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
import { createExpAccount, updateExpAccount } from "@/app/(protected)/expenses/_actions";
import {
  ACCOUNT_KIND_LABEL,
  AccountKind,
  Currency,
  LEGAL_ENTITY_LABEL,
  LegalEntity,
  type ExpAccount,
} from "@/lib/schemas";
import type { ParserOption } from "@/lib/expenses/parsers";
import { FieldLabel, SelectField, TextField } from "./field";

export function AccountDialog({
  account,
  parsers,
  trigger,
}: {
  account?: ExpAccount;
  parsers: ParserOption[];
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isEdit = !!account;

  const submit = async (fd: FormData) => {
    try {
      if (isEdit && account) await updateExpAccount(account.id, fd);
      else await createExpAccount(fd);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не сохранилось");
    }
  };

  return (
    <>
      <span onClick={() => setOpen(true)} className="inline-flex">
        {trigger}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">
              {isEdit ? "Счёт" : "Новый счёт"}
            </DialogTitle>
          </DialogHeader>
          <form action={submit} className="space-y-4">
            <TextField name="name" label="Название" required defaultValue={account?.name} placeholder="Mercury USD" />
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                name="kind"
                label="Тип"
                defaultValue={account?.kind ?? "bank"}
                options={AccountKind.options.map((k) => ({ value: k, label: ACCOUNT_KIND_LABEL[k] }))}
              />
              <TextField name="bank" label="Банк / сервис" defaultValue={account?.bank} placeholder="Mercury" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                name="legal_entity"
                label="Юрлицо"
                defaultValue={account?.legal_entity ?? "interexy_us"}
                allowEmpty="— без юрлица (источник средств) —"
                options={LegalEntity.options.map((e) => ({ value: e, label: LEGAL_ENTITY_LABEL[e] }))}
              />
              <SelectField
                name="currency"
                label="Валюта"
                defaultValue={account?.currency ?? "USD"}
                options={Currency.options.map((c) => ({ value: c, label: c }))}
              />
            </div>
            <TextField name="holder" label="Владелец (для личных счетов)" defaultValue={account?.holder} />
            <SelectField
              name="parser_kind"
              label="Парсер выписок"
              defaultValue={account?.parser_kind ?? ""}
              allowEmpty="Авто по расширению файла"
              options={parsers.map((p) => ({ value: p.id, label: p.label }))}
            />
            <div className="space-y-1.5">
              <FieldLabel htmlFor="notes">Заметки</FieldLabel>
              <Textarea id="notes" name="notes" rows={2} defaultValue={account?.notes ?? ""} />
            </div>
            {isEdit ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="hidden" name="is_active" value="false" />
                <input
                  type="checkbox"
                  name="is_active"
                  value="true"
                  defaultChecked={account?.is_active !== false}
                  className="size-4"
                />
                Активен
              </label>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Отмена
              </Button>
              <Button type="submit">{isEdit ? "Сохранить" : "Создать"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
