"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reportActionError } from "@/lib/client-errors";
import { importStaffFromRegistry } from "@/app/(protected)/expenses/_actions";
import type { DevCandidate } from "@/lib/data/expenses";
import { LEGAL_ENTITY_LABEL, LegalEntity } from "@/lib/schemas";
import { SelectField, TextField } from "./field";

export function StaffImportDialog({ candidates, defaultStart }: { candidates: DevCandidate[]; defaultStart: string }) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const toggleAll = (on: boolean) => setChecked(on ? new Set(candidates.map((c) => c.dev_name)) : new Set());
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={candidates.length === 0} title={candidates.length === 0 ? "Все активные разработчики уже в штате" : undefined}>
        Из реестра разработчиков ({candidates.length})
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">Импорт из реестра</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Берётся имя, тип и зарплата (USD в месяц) из Projects. Юрлицо и дату начала задаёшь здесь, потом правятся по одному.
          </p>
          <form
            action={async (fd) => {
              try {
                const n = await importStaffFromRegistry(fd);
                toast.success(`Добавлено в штат: ${n}`);
                setChecked(new Set());
                setOpen(false);
              } catch (err) {
                reportActionError(err, "Не импортировалось");
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <SelectField name="legal_entity" label="Юрлицо для всех" defaultValue="interexy_us" options={LegalEntity.options.map((e) => ({ value: e, label: LEGAL_ENTITY_LABEL[e] }))} />
              <TextField name="start_date" label="Дата начала" type="date" defaultValue={defaultStart} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span>Выбрано: {checked.size} из {candidates.length}</span>
              <span className="space-x-2">
                <button type="button" className="underline" onClick={() => toggleAll(true)}>все</button>
                <button type="button" className="underline" onClick={() => toggleAll(false)}>никого</button>
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto rounded border divide-y">
              {candidates.map((c) => (
                <label key={c.dev_name} className="flex items-center gap-2 px-2 py-1.5 text-sm">
                  <input
                    type="checkbox"
                    name="dev_name"
                    value={c.dev_name}
                    checked={checked.has(c.dev_name)}
                    onChange={(e) => {
                      const next = new Set(checked);
                      if (e.target.checked) next.add(c.dev_name);
                      else next.delete(c.dev_name);
                      setChecked(next);
                    }}
                    className="size-4"
                  />
                  <span className="flex-1 truncate">{c.dev_name}</span>
                  <span className="text-xs text-muted-foreground">{c.employment_type === "staff" ? "штат" : "фриланс"} · {c.projects} пр.</span>
                  <span className="font-mono text-xs w-20 text-right">{c.salary ? `$${c.salary.toLocaleString("en-US")}` : "—"}</span>
                </label>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Отмена</Button>
              <Button type="submit" disabled={checked.size === 0}>Добавить {checked.size}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
