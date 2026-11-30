"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reportActionError } from "@/lib/client-errors";
import { uploadStatement } from "@/app/(protected)/expenses/_actions";

export function UploadStatementForm({
  accountId,
  accept,
  hint,
}: {
  accountId: string;
  accept: string;
  hint: string;
}) {
  const [pending, start] = useTransition();
  const [fileName, setFileName] = useState<string>("");
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <form
      className="flex flex-wrap items-end gap-3"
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
      <input type="hidden" name="account_id" value={accountId} />
      <div className="space-y-1.5">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Файл выписки</div>
        <Input
          ref={inputRef}
          type="file"
          name="file"
          accept={accept}
          required
          disabled={pending}
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
          className="w-72"
        />
      </div>
      <Button type="submit" disabled={pending || !fileName}>
        {pending ? "Разбираю…" : "Загрузить и показать превью"}
      </Button>
      <div className="basis-full font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        {hint}
      </div>
    </form>
  );
}
