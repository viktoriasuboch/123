"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reportActionError } from "@/lib/client-errors";
import { savePayrollMonth } from "@/app/(protected)/expenses/_actions";
import type { PayrollColumn, PayrollEntity } from "@/lib/expenses/payroll";
import { fmtMoney } from "@/lib/calc";

type Values = Record<string, Record<string, string>>;

const num = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
};

/** Month × legal entity grid of manual payroll in USD, with the bank payouts alongside. */
export function PayrollMonthForm({
  month,
  columns,
  entities,
  initial,
  bank,
}: {
  month: string;
  columns: PayrollColumn[];
  entities: Array<{ entity: PayrollEntity; label: string; hint: string }>;
  initial: Record<string, Record<string, number>>;
  bank: Record<string, number | null>;
}) {
  const start: Values = Object.fromEntries(
    entities.map(({ entity }) => [
      entity,
      Object.fromEntries(columns.map((k) => [k.id, initial[entity]?.[k.id] == null ? "" : String(initial[entity][k.id])])),
    ]),
  );
  const [values, setValues] = useState<Values>(start);
  const editable = (entity: PayrollEntity, k: PayrollColumn) => k.shared === (entity === "all");
  const [pending, run] = useTransition();
  const dirty = JSON.stringify(values) !== JSON.stringify(start);
  const invalid = Object.values(values).some((r) => Object.values(r).some((s) => s.trim() !== "" && (num(s) === null || (num(s) as number) < 0)));

  const rowTotal = (e: string) => columns.reduce((s, k) => s + (num(values[e][k.id]) ?? 0), 0);
  const colTotal = (k: string) => entities.reduce((s, { entity }) => s + (num(values[entity][k]) ?? 0), 0);
  const grand = entities.reduce((s, { entity }) => s + rowTotal(entity), 0);
  const bankTotal = entities.reduce((s, { entity }) => s + (bank[entity] ?? 0), 0);

  const save = () =>
    run(async () => {
      try {
        const entries = entities.flatMap(({ entity }) =>
          columns.filter((k) => editable(entity, k)).map((k) => ({ entity, category_id: k.id, amount: num(values[entity][k.id]) })),
        );
        const r = await savePayrollMonth({ month, entries });
        toast.success(`Сохранено: ${r.saved}${r.removed ? `, очищено: ${r.removed}` : ""}`);
      } catch (err) {
        reportActionError(err, "Не сохранилось");
      }
    });

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Юрлицо</TableHead>
              {columns.map((k) => (
                <TableHead key={k.id} className="text-right">{k.label}, USD</TableHead>
              ))}
              <TableHead className="text-right">Итого в расходах</TableHead>
              <TableHead className="text-right" title="Зарплатные выплаты из выписок этого юрлица, оплаченные в этом месяце. В расходы не идут.">
                По выпискам банка
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entities.map(({ entity, label, hint }) => (
              <TableRow key={entity}>
                <TableCell>
                  <div className="font-medium">{label}</div>
                  <div className="text-xs text-muted-foreground">{hint}</div>
                </TableCell>
                {columns.map((k) => (
                  <TableCell key={k.id} className="text-right">
                    {editable(entity, k) ? (
                      <Input
                        inputMode="decimal"
                        value={values[entity][k.id]}
                        placeholder="—"
                        onChange={(ev) => setValues((v) => ({ ...v, [entity]: { ...v[entity], [k.id]: ev.target.value } }))}
                        className="ml-auto h-8 w-28 text-right tabular-nums"
                      />
                    ) : (
                      <span className="text-muted-foreground/40">·</span>
                    )}
                  </TableCell>
                ))}
                <TableCell className="text-right tabular-nums">{fmtMoney(rowTotal(entity))}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {entity === "all" ? "" : bank[entity] == null ? "нет курса" : bank[entity] ? fmtMoney(bank[entity] as number) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>Итого</TableCell>
              {columns.map((k) => (
                <TableCell key={k.id} className="text-right tabular-nums">{fmtMoney(colTotal(k.id))}</TableCell>
              ))}
              <TableCell className="text-right tabular-nums font-medium">{fmtMoney(grand)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{fmtMoney(bankTotal)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <div className="flex items-center justify-end gap-3">
        {invalid ? <span className="text-xs text-destructive">Только числа ≥ 0</span> : null}
        {dirty && !invalid ? <span className="text-xs text-muted-foreground">Есть несохранённые изменения</span> : null}
        <Button onClick={save} disabled={pending || !dirty || invalid}>{pending ? "Сохраняю…" : "Сохранить месяц"}</Button>
      </div>
    </div>
  );
}
