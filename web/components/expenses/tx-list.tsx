import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CategoryOption } from "@/lib/expenses/categories";
import { fmtAmount, fmtSigned } from "@/lib/expenses/format";
import { shortMonthLabel } from "@/lib/expenses/months";
import type { ExpTransaction } from "@/lib/schemas";
import { fmtDate, fmtMoney } from "@/lib/calc";
import { TxEditButton } from "./tx-edit-button";
import { TxSelectAll, TxSelectBox } from "./tx-bulk";

export type TxListRow = {
  tx: ExpTransaction;
  /** Portion shown in this view (amortised months show a slice). */
  amount?: number;
  month?: string;
  usd?: number | null;
};

/**
 * The one transaction table of the module: date · description · amount ·
 * category · comment · edit. `selectable` adds checkboxes for bulk
 * assignment (needs TxSelectionProvider around it).
 */
export function TxList({
  rows,
  categories,
  accountName,
  selectable = false,
  showUsd = false,
}: {
  rows: TxListRow[];
  categories: CategoryOption[];
  accountName: Map<string, string>;
  selectable?: boolean;
  showUsd?: boolean;
}) {
  const label = new Map(categories.map((c) => [c.id, c.label]));
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {selectable ? (
              <TableHead className="w-8">
                <TxSelectAll ids={rows.filter((r) => !r.tx.is_internal_transfer).map((r) => r.tx.id)} />
              </TableHead>
            ) : null}
            <TableHead className="w-28">Дата</TableHead>
            <TableHead>Транзакция</TableHead>
            <TableHead className="text-right">Сумма</TableHead>
            <TableHead>Категория</TableHead>
            <TableHead>Комментарий</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ tx, amount, month, usd }, i) => {
            const portion = amount !== undefined && amount !== tx.amount;
            const category = tx.is_internal_transfer
              ? <span className="text-muted-foreground">внутренний перевод</span>
              : tx.direction === "income"
                ? <span className="text-muted-foreground">поступление</span>
                : tx.category_id
                  ? label.get(tx.category_id) ?? "?"
                  : <span className="text-warn">без категории</span>;
            return (
              <TableRow key={`${tx.id}-${month ?? ""}-${i}`} className={tx.is_internal_transfer ? "opacity-60" : ""}>
                {selectable ? (
                  <TableCell><TxSelectBox id={tx.id} disabled={tx.is_internal_transfer === true} /></TableCell>
                ) : null}
                <TableCell className="whitespace-nowrap align-top">{fmtDate(tx.tx_date)}</TableCell>
                <TableCell className="max-w-md align-top">
                  <div className="truncate" title={tx.description}>{tx.description}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {[tx.counterparty, accountName.get(tx.account_id), tx.amortize_months ? `разноска ${tx.amortize_months} мес` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </TableCell>
                <TableCell className={`text-right font-mono whitespace-nowrap align-top ${tx.direction === "income" ? "text-good" : ""}`}>
                  {portion ? fmtAmount(amount as number, tx.currency) : fmtSigned(tx.amount, tx.direction, tx.currency)}
                  {portion ? (
                    <div className="text-[10px] text-muted-foreground">
                      {month ? `${shortMonthLabel(month)} · ` : ""}из {fmtAmount(tx.amount, tx.currency)}
                    </div>
                  ) : null}
                  {showUsd && tx.currency !== "USD" ? (
                    <div className="text-[10px] text-muted-foreground">{usd == null ? "нет курса" : fmtMoney(usd)}</div>
                  ) : null}
                </TableCell>
                <TableCell className="align-top text-sm">{category}</TableCell>
                <TableCell className="align-top text-xs text-muted-foreground max-w-xs">
                  <div className="line-clamp-2">{tx.comment ?? ""}</div>
                </TableCell>
                <TableCell className="align-top text-right">
                  <TxEditButton tx={tx} categories={categories} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
