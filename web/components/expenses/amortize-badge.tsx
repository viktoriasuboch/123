"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { ExpTransaction } from "@/lib/schemas";
import { shortMonthLabel } from "@/lib/expenses/months";
import { AmortizeDialog } from "./amortize-dialog";

/**
 * Clickable amortisation state of an expense row: "разноска N мес с …",
 * a suggestion when the category carries a default, or a quiet "⟲".
 */
export function AmortizeBadge({
  tx,
  suggested,
}: {
  tx: ExpTransaction;
  suggested: number | null;
}) {
  const [open, setOpen] = useState(false);
  if (tx.direction !== "expense" || tx.is_internal_transfer) return null;
  const current = tx.amortize_months && tx.amortize_from
    ? { months: tx.amortize_months, from: tx.amortize_from.slice(0, 7) }
    : null;
  const label = current
    ? `разноска ${current.months} мес с ${shortMonthLabel(current.from)}`
    : suggested
      ? `разнести на ${suggested}?`
      : "⟲";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Разнести по месяцам" className="inline-flex">
        {current ? (
          <Badge variant="secondary">{label}</Badge>
        ) : suggested ? (
          <Badge variant="outline" className="text-warn border-warn/50">{label}</Badge>
        ) : (
          <span className="text-xs text-muted-foreground/60 hover:text-primary">{label}</span>
        )}
      </button>
      {open ? (
        <AmortizeDialog
          transactionId={tx.id}
          description={tx.description}
          amount={tx.amount}
          currency={tx.currency}
          paidMonth={tx.tx_date.slice(0, 7)}
          current={current}
          suggested={suggested}
          open={open}
          onOpenChange={setOpen}
        />
      ) : null}
    </>
  );
}
