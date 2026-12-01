"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reportActionError } from "@/lib/client-errors";
import {
  createExpRule,
  deleteExpRule,
  testExpRule,
  updateExpRule,
  type RuleTestResult,
} from "@/app/(protected)/expenses/_actions";
import type { ExpRule } from "@/lib/schemas";
import type { CategoryOption } from "@/lib/expenses/categories";
import { fmtSigned } from "@/lib/expenses/format";
import { fmtDate } from "@/lib/calc";
import { SelectField, TextField } from "./field";

export type RulePrefill = Partial<Pick<ExpRule, "name" | "description_contains" | "counterparty_contains" | "category_id" | "direction" | "account_id">>;

export function RuleDialog({
  rule,
  prefill,
  accounts,
  categories,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  rule?: ExpRule;
  prefill?: RulePrefill;
  accounts: Array<{ id: string; name: string }>;
  categories: CategoryOption[];
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (o: boolean) => {
    setInnerOpen(o);
    onOpenChange?.(o);
  };
  const isEdit = !!rule;
  const base = rule ?? prefill ?? {};
  const [test, setTest] = useState<RuleTestResult | null>(null);
  const [testing, startTest] = useTransition();

  const submit = async (fd: FormData) => {
    try {
      if (isEdit && rule) await updateExpRule(rule.id, fd);
      else await createExpRule(fd);
      setTest(null);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не сохранилось");
    }
  };
  const remove = async () => {
    if (!rule || !confirm(`Удалить правило «${rule.name}»?`)) return;
    try {
      await deleteExpRule(rule.id);
      setOpen(false);
    } catch (err) {
      reportActionError(err, "Не удалилось");
    }
  };

  return (
    <>
      {trigger ? <span onClick={() => setOpen(true)} className="inline-flex">{trigger}</span> : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">{isEdit ? "Правило" : "Новое правило"}</DialogTitle>
          </DialogHeader>
          <form
            action={submit}
            className="space-y-4"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
            }}
          >
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <TextField name="name" label="Название" required defaultValue={base.name ?? ""} />
              <TextField name="priority" label="Приоритет" defaultValue={String(rule?.priority ?? 100)} inputMode="decimal" />
            </div>
            <div className="rounded border p-3 space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Условия (все заданные должны совпасть)</div>
              <TextField name="description_contains" label="Описание или контрагент содержит" defaultValue={base.description_contains ?? ""} />
              <TextField name="counterparty_contains" label="Контрагент содержит" defaultValue={base.counterparty_contains ?? ""} />
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  name="account_id"
                  label="Счёт"
                  defaultValue={base.account_id ?? ""}
                  allowEmpty="любой"
                  options={accounts.map((a) => ({ value: a.id, label: a.name }))}
                />
                <SelectField
                  name="direction"
                  label="Направление"
                  defaultValue={base.direction ?? ""}
                  allowEmpty="любое"
                  options={[{ value: "expense", label: "Расход" }, { value: "income", label: "Поступление" }]}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <TextField name="amount_min" label="Сумма от" defaultValue={rule?.amount_min == null ? "" : String(rule.amount_min)} inputMode="decimal" />
                <TextField name="amount_max" label="Сумма до" defaultValue={rule?.amount_max == null ? "" : String(rule.amount_max)} inputMode="decimal" />
              </div>
            </div>
            <div className="rounded border p-3 space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Результат</div>
              <SelectField
                name="category_id"
                label="Категория"
                defaultValue={base.category_id ?? ""}
                allowEmpty="— без категории —"
                options={categories.map((c) => ({ value: c.id, label: c.label }))}
              />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="mark_internal" value="true" defaultChecked={rule?.mark_internal === true} className="size-4" />
                Пометить как внутренний перевод (не расход)
              </label>
            </div>
            {isEdit ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="hidden" name="is_active" value="false" />
                <input type="checkbox" name="is_active" value="true" defaultChecked={rule?.is_active !== false} className="size-4" />
                Включено
              </label>
            ) : (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="apply_now" value="true" defaultChecked className="size-4" />
                Сразу применить к транзакциям без категории
              </label>
            )}

            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testing}
                onClick={(e) => {
                  const form = (e.currentTarget as HTMLButtonElement).form;
                  if (!form) return;
                  const fd = new FormData(form);
                  startTest(async () => {
                    try {
                      setTest(await testExpRule(fd));
                    } catch (err) {
                      reportActionError(err, "Проверка не удалась");
                    }
                  });
                }}
              >
                {testing ? "Проверяю…" : "Проверить на существующих транзакциях"}
              </Button>
              {test ? (
                <div className="rounded border bg-muted/30 p-2 text-xs space-y-1">
                  <div>
                    Подходит <b>{test.total}</b> транзакций, из них без категории — <b>{test.uncategorized}</b>.
                  </div>
                  {test.sample.map((t) => (
                    <div key={t.id} className="flex gap-2 truncate">
                      <span className="text-muted-foreground whitespace-nowrap">{fmtDate(t.tx_date)}</span>
                      <span className="truncate">{t.description}</span>
                      <span className="ml-auto font-mono whitespace-nowrap">{fmtSigned(t.amount, t.direction, t.currency)}</span>
                    </div>
                  ))}
                  {test.total > test.sample.length ? <div className="text-muted-foreground">…и ещё {test.total - test.sample.length}</div> : null}
                </div>
              ) : null}
            </div>

            <DialogFooter className="sm:justify-between">
              {isEdit ? <Button type="button" variant="ghost" className="text-destructive" onClick={remove}>Удалить</Button> : <span />}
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
