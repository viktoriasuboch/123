"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reportActionError } from "@/lib/client-errors";
import { savePayrollMonth } from "@/app/(protected)/expenses/_actions";
import { PAYROLL_KINDS, type PayrollKind } from "@/lib/expenses/payroll";
import type { LegalEntityValue } from "@/lib/schemas";
import { fmtMoney } from "@/lib/calc";

type Values = Record<string, Record<PayrollKind, string>>;

const num = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
};

/** Month × legal entity grid of manual payroll in USD, with the bank payouts alongside. */
export function PayrollMonthForm({
  month,
  entities,
  initial,
  bank,
}: {
  month: string;
  entities: Array<{ entity: LegalEntityValue; label: string; hint: string }>;
  initial: Record<string, Partial<Record<PayrollKind, number>>>;
  bank: Record<string, number | null>;
}) {
  const start: Values = Object.fromEntries(
    entities.map(({ entity }) => [
      entity,
      Object.fromEntries(PAYROLL_KINDS.map((k) => [k.key, initial[entity]?.[k.key] == null ? "" : String(initial[entity]?.[k.key])])) as Record<PayrollKind, string>,
    ]),
  );
  const [values, setValues] = useState<Values>(start);
  const [pending, run] = useTransition();
  const dirty = JSON.stringify(values) !== JSON.stringify(start);
  const invalid = Object.values(values).some((r) => Object.values(r).some((s) => s.trim() !== "" && (num(s) === null || (num(s) as number) < 0)));

  const rowTotal = (e: string) => PAYROLL_KINDS.reduce((s, k) => s + (num(values[e][k.key]) ?? 0), 0);
  const colTotal = (k: PayrollKind) => entities.reduce((s, { entity }) => s + (num(values[entity][k]) ?? 0), 0);
  const grand = entities.reduce((s, { entity }) => s + rowTotal(entity), 0);
  const bankTotal = entities.reduce((s, { entity }) => s + (bank[entity] ?? 0), 0);

  const save = () =>
    run(async () => {
      try {
        const entries = entities.flatMap(({ entity }) =>
          PAYROLL_KINDS.map((k) => ({ entity, kind: k.key, amount: num(values[entity][k.key]) })),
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
              {PAYROLL_KINDS.map((k) => (
                <TableHead key={k.key} className="text-right">{k.label}, USD</TableHead>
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
                {PAYROLL_KINDS.map((k) => (
                  <TableCell key={k.key} className="text-right">
                    <Input
                      inputMode="decimal"
                      value={values[entity][k.key]}
                      placeholder="—"
                      onChange={(ev) => setValues((v) => ({ ...v, [entity]: { ...v[entity], [k.key]: ev.target.value } }))}
                      className="ml-auto h-8 w-32 text-right tabular-nums"
                    />
                  </TableCell>
                ))}
                <TableCell className="text-right tabular-nums">{fmtMoney(rowTotal(entity))}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {bank[entity] == null ? "нет курса" : bank[entity] ? fmtMoney(bank[entity] as number) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>Итого</TableCell>
              {PAYROLL_KINDS.map((k) => (
                <TableCell key={k.key} className="text-right tabular-nums">{fmtMoney(colTotal(k.key))}</TableCell>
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
