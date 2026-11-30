"use client";

import { useState, useTransition } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reportActionError } from "@/lib/client-errors";
import { uploadStatement } from "@/app/(protected)/expenses/_actions";
import { FieldLabel, SELECT_CLASS } from "./field";

export function UploadStatementDialog({
  accounts,
}: {
  accounts: Array<{ id: string; name: string; parser_accepts: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [hasFile, setHasFile] = useState(false);
  const [pending, start] = useTransition();
  const accept = accounts.find((a) => a.id === accountId)?.parser_accepts ?? ".csv,.xlsx,.pdf";

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} disabled={accounts.length === 0} className="font-mono text-[10px] uppercase tracking-[0.15em]">
        <Upload className="size-3.5" /> Загрузить выписку
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">Загрузить выписку</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              start(async () => {
                try {
                  await uploadStatement(fd);
                } catch (err) {
                  reportActionError(err, "Не загрузилось");
                }
              });
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel htmlFor="upload-account">Счёт</FieldLabel>
              <select
                id="upload-account"
                name="account_id"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                disabled={pending}
                className={SELECT_CLASS}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="upload-file">Файл (CSV, XLSX, PDF)</FieldLabel>
              <Input
                id="upload-file"
                type="file"
                name="file"
                accept={accept}
                required
                disabled={pending}
                onChange={(e) => setHasFile(!!e.target.files?.length)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Дальше откроется превью: сколько строк, дублей и сколько распознано правилами. В базу ничего не попадёт, пока не нажмёшь «Подтвердить».
            </p>
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Отмена</Button>
              <Button type="submit" disabled={pending || !hasFile || !accountId}>{pending ? "Разбираю…" : "Показать превью"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
