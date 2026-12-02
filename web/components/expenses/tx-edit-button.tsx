"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { reportActionError } from "@/lib/client-errors";
import { updateTransaction } from "@/app/(protected)/expenses/_actions";
import type { CategoryOption } from "@/lib/expenses/categories";
import { fmtSigned } from "@/lib/expenses/format";
import type { ExpTransaction } from "@/lib/schemas";
import { fmtDate } from "@/lib/calc";
import { CategoryPicker } from "./category-picker";
import { AmortizeDialog } from "./amortize-dialog";
import { FieldLabel } from "./field";

const ruleSeed = (tx: ExpTransaction) =>
  (tx.counterparty ?? tx.description).replace(/\s+[\d/.:#*-]+$/, "").trim().slice(0, 80);

export function TxEditButton({
  tx,
  categories,
}: {
  tx: ExpTransaction;
  categories: CategoryOption[];
}) {
  const [open, setOpen] = useState(false);
  const [amortOpen, setAmortOpen] = useState(false);
  const [categoryId, setCategoryId] = useState(tx.category_id ?? "");
  const [comment, setComment] = useState(tx.comment ?? "");
  const [internal, setInternal] = useState(tx.is_internal_transfer === true);
  const [makeRule, setMakeRule] = useState(false);
  const [txDate, setTxDate] = useState(tx.tx_date);
  const [amount, setAmount] = useState(String(tx.amount));
  const manual = tx.source === "manual";
  const [ruleText, setRuleText] = useState(ruleSeed(tx));
  const [pending, start] = useTransition();
  const suggested = categories.find((c) => c.id === categoryId)?.default_amortize_months ?? null;

  const reset = () => {
    setCategoryId(tx.category_id ?? "");
    setComment(tx.comment ?? "");
    setInternal(tx.is_internal_transfer === true);
    setMakeRule(false);
    setRuleText(ruleSeed(tx));
    setTxDate(tx.tx_date);
    setAmount(String(tx.amount));
  };

  const save = () =>
    start(async () => {
      try {
        const res = await updateTransaction(tx.id, {
          category_id: internal ? null : categoryId || null,
          comment,
          is_internal_transfer: internal,
          rule_contains: makeRule ? ruleText.trim() || null : null,
          ...(manual ? { tx_date: txDate, amount: Number(amount.replace(",", ".")) || undefined } : {}),
        });
        if (makeRule) toast.success(res.applied > 0 ? `Правило создано, применено ещё к ${res.applied}` : "Правило создано");
        setOpen(false);
      } catch (err) {
        reportActionError(err, "Не сохранилось");
      }
    });

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        title="Изменить"
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl tracking-wide">Транзакция</DialogTitle>
          </DialogHeader>
          <div className="rounded border bg-muted/30 p-3 text-sm space-y-1">
            {manual ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Input type="date" value={txDate} disabled={pending} onChange={(e) => setTxDate(e.target.value)} className="h-8 w-40" />
                <span className="flex items-center gap-1 font-mono">
                  {tx.direction === "expense" ? "−" : "+"}
                  <Input inputMode="decimal" value={amount} disabled={pending} onChange={(e) => setAmount(e.target.value)} className="h-8 w-28 text-right" />
                  {tx.currency}
                </span>
              </div>
            ) : (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">{fmtDate(tx.tx_date)}</span>
                <span className="font-mono">{fmtSigned(tx.amount, tx.direction, tx.currency)}</span>
              </div>
            )}
            <div className="break-words">{tx.description}</div>
            {tx.counterparty ? <div className="text-xs text-muted-foreground">{tx.counterparty}</div> : null}
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <CategoryPicker
                categories={categories}
                value={internal ? "" : categoryId}
                disabled={pending || internal}
                onChange={setCategoryId}
                emptyLabel={tx.direction === "income" ? "— доход (без категории) —" : undefined}
              />
              {tx.direction === "income" ? (
                <p className="text-xs text-muted-foreground">
                  Доход от клиента — без категории. Возврат денег за покупку — выбери категорию покупки: сумма вычтется из её расхода.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <FieldLabel htmlFor={`comment-${tx.id}`}>Комментарий</FieldLabel>
              <Textarea id={`comment-${tx.id}`} rows={2} value={comment} disabled={pending} onChange={(e) => setComment(e.target.value)} />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={internal} disabled={pending} onChange={(e) => setInternal(e.target.checked)} />
              Внутренний перевод между своими счетами (не расход)
            </label>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={makeRule} disabled={pending} onChange={(e) => setMakeRule(e.target.checked)} />
                Запомнить: такие транзакции дальше относить сюда же
              </label>
              {makeRule ? (
                <div className="space-y-1 pl-6">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Если описание содержит</div>
                  <Input value={ruleText} disabled={pending} onChange={(e) => setRuleText(e.target.value)} />
                </div>
              ) : null}
            </div>

            {tx.direction === "expense" && !internal ? (
              <button
                type="button"
                className="text-xs text-muted-foreground underline hover:text-foreground"
                onClick={() => {
                  setOpen(false);
                  setAmortOpen(true);
                }}
              >
                {tx.amortize_months ? `Разноска: ${tx.amortize_months} мес — изменить` : "Разнести по месяцам…"}
              </button>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Отмена</Button>
            <Button type="button" disabled={pending || (makeRule && ruleText.trim().length < 2)} onClick={save}>
              {pending ? "Сохраняю…" : "Сохранить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {amortOpen ? (
        <AmortizeDialog
          transactionId={tx.id}
          description={tx.description}
          amount={tx.amount}
          currency={tx.currency}
          paidMonth={tx.tx_date.slice(0, 7)}
          current={tx.amortize_months && tx.amortize_from ? { months: tx.amortize_months, from: tx.amortize_from.slice(0, 7) } : null}
          suggested={suggested}
          open={amortOpen}
          onOpenChange={setAmortOpen}
        />
      ) : null}
    </>
  );
}
