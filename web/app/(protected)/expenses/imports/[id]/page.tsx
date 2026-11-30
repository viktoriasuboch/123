import Link from "next/link";
import { notFound } from "next/navigation";
import { ClosingBalanceForm, ImportActions } from "@/components/expenses/import-actions";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getExpAccount, getExpImport, listExpCategories } from "@/lib/data/expenses";
import { fmtAmount, fmtSigned } from "@/lib/expenses/format";
import { StagedPayload } from "@/lib/schemas";
import { fmtDate } from "@/lib/calc";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

const PREVIEW_LIMIT = 300;

export default async function ImportPreviewPage({ params }: { params: Params }) {
  const { id } = await params;
  const imp = await getExpImport(id);
  if (!imp) notFound();
  const [account, categories] = await Promise.all([
    getExpAccount(imp.account_id),
    listExpCategories(),
  ]);
  if (!account) notFound();

  const staged = StagedPayload.safeParse(imp.staged);
  const rows = staged.success ? staged.data.rows : [];
  const warnings = staged.success ? staged.data.warnings : [];
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const fresh = rows.filter((r) => !r.duplicate);
  const byRule = fresh.filter((r) => r.rule_id).length;
  const internal = fresh.filter((r) => r.is_internal_transfer).length;
  const uncategorized = fresh.filter((r) => !r.category_id && !r.is_internal_transfer).length;
  const isPreview = imp.status === "preview";

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Link
          href={`/expenses/accounts/${account.id}`}
          className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground inline-block"
        >
          ← {account.name}
        </Link>
        <div>
          <h1 className="font-display text-4xl text-primary tracking-wider">
            {isPreview ? "ПРЕВЬЮ ИМПОРТА" : "ИМПОРТ"}
          </h1>
          <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-muted-foreground mt-1">
            {imp.file_name} · {fmtDate(imp.period_from)} → {fmtDate(imp.period_to)} · {account.currency}
            {imp.storage_path ? (
              <>
                {" · "}
                <a href={`/expenses/imports/${imp.id}/file`} className="hover:text-foreground">скачать файл</a>
              </>
            ) : null}
          </p>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Транзакций в файле" value={imp.row_count} />
        <Stat label="Дублей (уже есть)" value={imp.duplicate_count} tone={imp.duplicate_count > 0 ? "warn" : undefined} />
        <Stat label="Распознано правилами" value={isPreview ? byRule : "—"} />
        <Stat label="Внутренних переводов" value={isPreview ? internal : "—"} />
        <Stat label="Без категории" value={isPreview ? uncategorized : imp.uncategorized_count} tone={uncategorized > 0 ? "warn" : undefined} />
      </section>

      <section className="rounded-md border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm">
            <span className="text-muted-foreground">Остаток на конец периода: </span>
            {imp.closing_balance == null ? (
              <span className="text-warn">в выписке не найден</span>
            ) : (
              <span className="font-mono">
                {fmtAmount(imp.closing_balance, account.currency)}
                <span className="text-xs text-muted-foreground"> · {imp.closing_balance_source === "manual" ? "введён вручную" : "из выписки"}</span>
              </span>
            )}
          </div>
          {isPreview ? (
            <ClosingBalanceForm importId={imp.id} value={imp.closing_balance ?? null} currency={account.currency} />
          ) : null}
        </div>
        {isPreview ? (
          <ImportActions importId={imp.id} freshCount={fresh.length} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Подтверждён {fmtDate(imp.committed_at)} · сохранено {imp.inserted_count} транзакций
            {imp.imported_by ? ` · ${imp.imported_by}` : ""}
          </p>
        )}
      </section>

      {warnings.length > 0 ? (
        <section className="rounded-md border border-warn/40 bg-card p-4 text-sm space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-warn">Замечания парсера</div>
          {warnings.slice(0, 20).map((w, i) => (
            <div key={i}>{w}</div>
          ))}
          {warnings.length > 20 ? <div className="text-muted-foreground">…и ещё {warnings.length - 20}</div> : null}
        </section>
      ) : null}

      {isPreview ? (
        <section className="space-y-3">
          <h2 className="font-display text-xl tracking-wide">Строки</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Дата</TableHead>
                <TableHead>Описание</TableHead>
                <TableHead>Контрагент</TableHead>
                <TableHead className="text-right">Сумма</TableHead>
                <TableHead>Статус</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, PREVIEW_LIMIT).map((r, i) => (
                <TableRow key={`${r.dedup_hash}-${i}`} className={r.duplicate ? "opacity-50" : ""}>
                  <TableCell className="whitespace-nowrap">{fmtDate(r.tx_date)}</TableCell>
                  <TableCell className="max-w-md truncate" title={r.description}>{r.description}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.counterparty ?? "—"}</TableCell>
                  <TableCell className={`text-right font-mono whitespace-nowrap ${r.direction === "income" ? "text-good" : ""}`}>
                    {fmtSigned(r.amount, r.direction, account.currency)}
                  </TableCell>
                  <TableCell className="space-x-1">
                    {r.duplicate ? <Badge variant="secondary">дубль</Badge> : null}
                    {r.is_internal_transfer ? <Badge variant="secondary">внутренний</Badge> : null}
                    {r.category_id ? <Badge variant="outline">{categoryName.get(r.category_id) ?? "категория"}</Badge> : null}
                    {!r.duplicate && !r.category_id && !r.is_internal_transfer ? (
                      <Badge variant="outline" className="text-warn">без категории</Badge>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length > PREVIEW_LIMIT ? (
            <p className="text-xs text-muted-foreground">Показаны первые {PREVIEW_LIMIT} из {rows.length}.</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "warn" }) {
  return (
    <div className="rounded-md border bg-card p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label}</div>
      <div className={`font-display text-3xl mt-1 ${tone === "warn" ? "text-warn" : ""}`}>{value}</div>
    </div>
  );
}
