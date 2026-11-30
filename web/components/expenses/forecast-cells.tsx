"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reportActionError } from "@/lib/client-errors";
import { lockForecastMonth, setForecastOverride } from "@/app/(protected)/expenses/_actions";
import { fmtMoney } from "@/lib/calc";

export function ForecastCell({
  categoryId,
  month,
  value,
  kind,
}: {
  categoryId: string | null;
  month: string;
  value: number;
  kind: "fact" | "avg" | "staff" | "manual" | "none";
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(String(Math.round(value)));
  const [pending, start] = useTransition();
  const editable = categoryId !== null && kind !== "fact" && kind !== "none";
  const save = () => {
    if (!categoryId) return;
    const fd = new FormData();
    fd.set("amount", text.replace(",", ".").replace(/\s/g, ""));
    start(async () => {
      try {
        await setForecastOverride(categoryId, month, fd);
        setEditing(false);
      } catch (err) {
        reportActionError(err, "Не сохранилось");
      }
    });
  };
  if (editing) {
    return (
      <input
        autoFocus
        type="text"
        inputMode="decimal"
        value={text}
        disabled={pending}
        placeholder="пусто = авто"
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setEditing(false);
        }}
        className="w-24 rounded border border-input bg-transparent px-1.5 py-0.5 text-right font-mono text-xs outline-none focus:border-ring"
      />
    );
  }
  const tone = kind === "manual" ? "text-primary" : kind === "staff" ? "text-good" : kind === "avg" ? "text-muted-foreground" : "";
  const title = kind === "manual" ? "Ручное значение (клик — изменить, пусто — вернуть авто)" : kind === "staff" ? "ФОТ из раздела «Штат» (клик — перезаписать)" : kind === "avg" ? "Среднее за окно (клик — перезаписать)" : kind === "fact" ? "Факт" : "";
  const body = (
    <>
      {value > 0.5 ? fmtMoney(value) : <span className="text-muted-foreground/40">·</span>}
      {kind === "manual" ? <span className="ml-1 text-[9px] uppercase">ручн.</span> : null}
    </>
  );
  return editable ? (
    <button type="button" title={title} onClick={() => { setText(String(Math.round(value))); setEditing(true); }} className={`font-mono text-xs hover:underline ${tone} ${pending ? "opacity-50" : ""}`}>
      {body}
    </button>
  ) : (
    <span title={title} className={`font-mono text-xs ${tone}`}>{body}</span>
  );
}

export function LockMonthButton({ month, values }: { month: string; values: Array<{ category_id: string; amount_usd: number }> }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending || values.length === 0}
      title="Записать текущий прогноз как план месяца (ручные значения не трогаются)"
      onClick={() =>
        start(async () => {
          try {
            const n = await lockForecastMonth(month, values);
            toast.success(`План на ${month} зафиксирован: ${n} категорий`);
          } catch (err) {
            reportActionError(err, "Не зафиксировалось");
          }
        })
      }
    >
      {pending ? "…" : "🔒 план"}
    </Button>
  );
}
