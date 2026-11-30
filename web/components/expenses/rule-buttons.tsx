"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reportActionError } from "@/lib/client-errors";
import { autoPairTransfers, reapplyRules, toggleExpRule } from "@/app/(protected)/expenses/_actions";

export function ReapplyRulesButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const n = await reapplyRules();
            toast.success(n > 0 ? `Правила присвоили категорию ${n} транзакциям` : "Новых совпадений нет");
          } catch (err) {
            reportActionError(err, "Не получилось");
          }
        })
      }
    >
      {pending ? "Применяю…" : "Переприменить правила"}
    </Button>
  );
}

export function AutoPairButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const n = await autoPairTransfers();
            toast.success(n > 0 ? `Найдено внутренних переводов: ${n} пар` : "Парных переводов не найдено");
          } catch (err) {
            reportActionError(err, "Не получилось");
          }
        })
      }
    >
      {pending ? "Ищу…" : "Найти внутренние переводы"}
    </Button>
  );
}

export function RuleActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <label className={`flex items-center gap-2 text-xs ${pending ? "opacity-50" : ""}`}>
      <input
        type="checkbox"
        className="size-4"
        checked={active}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          start(async () => {
            try {
              await toggleExpRule(id, next);
            } catch (err) {
              reportActionError(err, "Не сохранилось");
            }
          });
        }}
      />
      {active ? "вкл" : "выкл"}
    </label>
  );
}
