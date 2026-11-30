"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reportActionError } from "@/lib/client-errors";
import {
  setTransactionCategory,
  setTransactionComment,
  setTransactionInternal,
} from "@/app/(protected)/expenses/_actions";
import type { CategoryOption } from "@/lib/expenses/categories";
import type { ExpTransaction } from "@/lib/schemas";
import { SELECT_CLASS } from "./field";
import { RuleDialog, type RulePrefill } from "./rule-dialog";
import { SplitDialog } from "./split-dialog";

function prefillFrom(tx: ExpTransaction, categoryId: string | null): RulePrefill {
  const cleaned = tx.description.replace(/\s+[\d/.:#-]+$/, "").trim();
  return {
    name: (tx.counterparty ?? cleaned).slice(0, 60),
    description_contains: tx.counterparty ? null : cleaned.slice(0, 80),
    counterparty_contains: tx.counterparty ?? null,
    category_id: categoryId,
    direction: tx.direction,
  };
}

export function TxCategoryCell({
  tx,
  categories,
  accounts,
  splits,
}: {
  tx: ExpTransaction;
  categories: CategoryOption[];
  accounts: Array<{ id: string; name: string }>;
  splits: Array<{ category_id: string; share: number }>;
}) {
  const [pending, start] = useTransition();
  const [ruleOpen, setRuleOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const categoryId = tx.category_id ?? null;
  const labelOf = new Map(categories.map((c) => [c.id, c.label]));

  if (tx.is_internal_transfer) {
    return <Badge variant="secondary">внутренний перевод</Badge>;
  }

  return (
    <div className={`flex flex-wrap items-center gap-1 ${pending ? "opacity-50" : ""}`}>
      {splits.length >= 2 ? (
        <button type="button" className="text-left text-xs" onClick={() => setSplitOpen(true)}>
          {splits.map((s) => (
            <div key={s.category_id}>
              {Math.round(s.share * 100)}% {labelOf.get(s.category_id) ?? "?"}
            </div>
          ))}
        </button>
      ) : (
        <select
          className={`${SELECT_CLASS} w-48 ${!categoryId ? "border-warn/60" : ""}`}
          value={categoryId ?? ""}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value || null;
            start(async () => {
              try {
                await setTransactionCategory(tx.id, next);
              } catch (err) {
                reportActionError(err, "Не сохранилось");
              }
            });
          }}
        >
          <option value="">— без категории —</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      )}
      <Button type="button" variant="ghost" size="sm" title="Создать правило из этой транзакции" onClick={() => setRuleOpen(true)}>⚡</Button>
      <Button type="button" variant="ghost" size="sm" title="Разделить между категориями" onClick={() => setSplitOpen(true)}>÷</Button>
      <RuleDialog
        open={ruleOpen}
        onOpenChange={setRuleOpen}
        prefill={prefillFrom(tx, categoryId)}
        accounts={accounts}
        categories={categories}
      />
      {splitOpen ? (
        <SplitDialog
          transactionId={tx.id}
          description={tx.description}
          categories={categories}
          initial={splits}
          open={splitOpen}
          onOpenChange={setSplitOpen}
        />
      ) : null}
    </div>
  );
}

export function TxCommentCell({ id, value }: { id: string; value: string | null }) {
  const [text, setText] = useState(value ?? "");
  const [pending, start] = useTransition();
  const save = () => {
    if ((value ?? "") === text.trim()) return;
    start(async () => {
      try {
        await setTransactionComment(id, text);
      } catch (err) {
        reportActionError(err, "Не сохранилось");
        setText(value ?? "");
      }
    });
  };
  return (
    <input
      type="text"
      value={text}
      disabled={pending}
      placeholder="комментарий"
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground/50 border-b border-transparent focus:border-border"
    />
  );
}

export function TxInternalToggle({ id, internal }: { id: string; internal: boolean }) {
  const [pending, start] = useTransition();
  return (
    <input
      type="checkbox"
      className="size-4"
      title="Внутренний перевод"
      checked={internal}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.checked;
        start(async () => {
          try {
            await setTransactionInternal(id, next);
          } catch (err) {
            reportActionError(err, "Не сохранилось");
          }
        });
      }}
    />
  );
}
