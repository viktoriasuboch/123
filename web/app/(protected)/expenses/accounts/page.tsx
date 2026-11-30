import Link from "next/link";
import { ExpensesNav } from "@/components/expenses/expenses-nav";
import { AccountDialog } from "@/components/expenses/account-dialog";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { lastImportByAccount, listExpAccounts } from "@/lib/data/expenses";
import { listParsers } from "@/lib/expenses/parsers";
import { ACCOUNT_KIND_LABEL, LEGAL_ENTITY_LABEL } from "@/lib/schemas";
import { fmtDate } from "@/lib/calc";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const [accounts, lastImports] = await Promise.all([listExpAccounts(), lastImportByAccount()]);
  const parsers = listParsers();
  const parserLabel = new Map(parsers.map((p) => [p.id, p.label]));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">СЧЕТА</h1>
          <ExpensesNav />
        </div>
        <AccountDialog
          parsers={parsers}
          trigger={
            <Button size="sm" className="font-mono text-[10px] uppercase tracking-[0.15em]">
              + Счёт
            </Button>
          }
        />
      </header>

      {accounts.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Счетов пока нет. Добавь первый — и загрузи его выписку.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Счёт</TableHead>
              <TableHead>Тип</TableHead>
              <TableHead>Юрлицо</TableHead>
              <TableHead>Валюта</TableHead>
              <TableHead>Парсер</TableHead>
              <TableHead>Последний импорт</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.map((a) => {
              const last = lastImports.get(a.id);
              return (
                <TableRow key={a.id} className={a.is_active === false ? "opacity-50" : ""}>
                  <TableCell>
                    <Link href={`/expenses/accounts/${a.id}`} className="font-medium hover:text-primary">
                      {a.name}
                    </Link>
                    {a.bank ? <div className="text-xs text-muted-foreground">{a.bank}</div> : null}
                    {a.holder ? <div className="text-xs text-muted-foreground">{a.holder}</div> : null}
                  </TableCell>
                  <TableCell>{ACCOUNT_KIND_LABEL[a.kind]}</TableCell>
                  <TableCell>{(a.legal_entity ? LEGAL_ENTITY_LABEL[a.legal_entity] : "— без юрлица")}</TableCell>
                  <TableCell className="font-mono">{a.currency}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {a.parser_kind ? (parserLabel.get(a.parser_kind) ?? a.parser_kind) : "авто"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {last ? `${fmtDate(last.period_to)} · ${last.inserted_count} строк` : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <AccountDialog
                      account={a}
                      parsers={parsers}
                      trigger={
                        <Button size="sm" variant="ghost">
                          Изменить
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
