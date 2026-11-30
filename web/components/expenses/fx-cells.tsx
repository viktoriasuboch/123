"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reportActionError } from "@/lib/client-errors";
import {
  clearFxManual,
  refreshFxMissing,
  refreshFxMonth,
  setFxManual,
} from "@/app/(protected)/expenses/_actions";

export function FxCell({
  currency,
  month,
  rate,
  isManual,
  autoRate,
  sampleCount,
}: {
  currency: string;
  month: string;
  rate: number | null;
  isManual: boolean;
  autoRate: number | null;
  sampleCount: number | null;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(rate === null ? "" : String(rate));
  const [pending, start] = useTransition();

  const save = () => {
    const fd = new FormData();
    fd.set("rate", text.replace(",", "."));
    start(async () => {
      try {
        await setFxManual(currency, month, fd);
        setEditing(false);
      } catch (err) {
        reportActionError(err, "Не сохранилось");
      }
    });
  };
  const reset = () =>
    start(async () => {
      try {
        await clearFxManual(currency, month);
        setEditing(false);
      } catch (err) {
        reportActionError(err, "Не сбросилось");
      }
    });

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <input
          autoFocus
          type="text"
          inputMode="decimal"
          value={text}
          disabled={pending}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") setEditing(false);
          }}
          className="w-24 rounded border border-input bg-transparent px-1.5 py-0.5 font-mono text-xs outline-none focus:border-ring"
        />
        <Button size="sm" variant="ghost" disabled={pending} onClick={save}>✓</Button>
        {isManual ? <Button size="sm" variant="ghost" disabled={pending} title="Вернуть авто-курс" onClick={reset}>↺</Button> : null}
      </span>
    );
  }
  const title = isManual
    ? `Вручную${autoRate != null ? ` · авто ${autoRate.toFixed(4)}` : ""}`
    : sampleCount
      ? `NBP · среднее из ${sampleCount} котировок`
      : "Нет курса — клик, чтобы ввести";
  return (
    <button
      type="button"
      title={title}
      onClick={() => {
        setText(rate === null ? "" : String(rate));
        setEditing(true);
      }}
      className={`font-mono text-xs hover:text-primary ${rate === null ? "text-warn" : ""} ${pending ? "opacity-50" : ""}`}
    >
      {rate === null ? "—" : rate.toFixed(4)}
      {isManual ? <span className="ml-1 text-[9px] uppercase text-muted-foreground">ручн.</span> : null}
    </button>
  );
}

export function RefreshMonthButton({ month }: { month: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      title="Обновить из NBP"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const r = await refreshFxMonth(month);
            toast.success(`${month}: записано ${r.written}${r.manualKept ? `, ручных сохранено ${r.manualKept}` : ""}${r.missing.length ? `, нет котировок: ${r.missing.join(", ")}` : ""}`);
          } catch (err) {
            reportActionError(err, "Не обновилось");
          }
        })
      }
      className={`text-xs text-muted-foreground hover:text-primary ${pending ? "opacity-50" : ""}`}
    >
      {pending ? "…" : "↻"}
    </button>
  );
}

export function RefreshMissingButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const rs = await refreshFxMissing();
            const written = rs.reduce((s, r) => s + r.written, 0);
            toast.success(rs.length === 0 ? "Все месяцы уже заполнены" : `Обновлено месяцев: ${rs.length}, записано курсов: ${written}`);
          } catch (err) {
            reportActionError(err, "Не загрузилось");
          }
        })
      }
    >
      {pending ? "Загружаю из NBP…" : "Загрузить недостающие из NBP"}
    </Button>
  );
}
