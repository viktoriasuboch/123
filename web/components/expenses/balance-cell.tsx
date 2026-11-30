"use client";

import { useState, useTransition } from "react";
import { reportActionError } from "@/lib/client-errors";
import { upsertBalance } from "@/app/(protected)/expenses/_actions";

const nf = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function BalanceCell({
  accountId,
  month,
  value,
  source,
}: {
  accountId: string;
  month: string;
  value: number | null;
  source: "statement" | "manual" | null;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value === null ? "" : String(value));
  const [pending, start] = useTransition();
  const save = () => {
    const fd = new FormData();
    fd.set("balance", text.replace(",", "."));
    start(async () => {
      try {
        await upsertBalance(accountId, month, fd);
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
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setEditing(false);
        }}
        className="w-28 rounded border border-input bg-transparent px-1.5 py-0.5 text-right font-mono text-xs outline-none focus:border-ring"
      />
    );
  }
  return (
    <button
      type="button"
      title={source === "statement" ? "Из выписки" : source === "manual" ? "Введено вручную" : "Клик — ввести остаток"}
      onClick={() => {
        setText(value === null ? "" : String(value));
        setEditing(true);
      }}
      className={`font-mono text-xs hover:text-primary ${pending ? "opacity-50" : ""} ${value === null ? "text-muted-foreground/40" : ""}`}
    >
      {value === null ? "·" : nf.format(value)}
      {source === "manual" ? <span className="ml-1 text-[9px] uppercase text-muted-foreground">ручн.</span> : null}
    </button>
  );
}
