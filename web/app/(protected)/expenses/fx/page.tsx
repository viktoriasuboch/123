import { SettingsNav } from "@/components/expenses/settings-nav";
import { FxCell, RefreshMissingButton, RefreshMonthButton } from "@/components/expenses/fx-cells";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { earliestTransactionMonth, listFxRates } from "@/lib/data/expenses";
import { addMonths, currentMonthKey, monthsBetween, shortMonthLabel } from "@/lib/expenses/months";
import { Currency } from "@/lib/schemas";

export const dynamic = "force-dynamic";

const ROWS = Currency.options.filter((c) => c !== "USD");

export default async function FxPage() {
  const now = currentMonthKey();
  const earliest = await earliestTransactionMonth();
  const from = earliest && earliest < addMonths(now, -11) ? earliest : addMonths(now, -11);
  const months = monthsBetween(from, now);
  const rates = await listFxRates(from, now);
  const byKey = new Map(rates.map((r) => [`${r.currency}|${r.month.slice(0, 7)}`, r]));
  const missing = ROWS.filter((c) => c !== "USDT").flatMap((c) => months.filter((m) => !byKey.has(`${c}|${m}`)).map((m) => `${c} ${m}`));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">КУРСЫ К USD</h1>
          <SettingsNav />
        </div>
        <RefreshMissingButton />
      </header>

      <p className="text-sm text-muted-foreground max-w-3xl">
        Среднемесячный курс: USD за одну единицу валюты, среднее дневных котировок Национального банка Польши (NBP) за месяц.
        USD и EUR котируются ежедневно, AED и BYN — раз в неделю. Клик по ячейке — ввести курс вручную; ручное значение
        помечено и не перезаписывается автозагрузкой. USD = 1 всегда, USDT = 1, если не задано иначе.
        {missing.length > 0 ? <> Не хватает: <span className="text-warn">{missing.length}</span> значений.</> : null}
      </p>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Валюта</TableHead>
              {months.map((m) => (
                <TableHead key={m} className="text-right whitespace-nowrap">
                  {shortMonthLabel(m)} <RefreshMonthButton month={m} />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ROWS.map((c) => (
              <TableRow key={c}>
                <TableCell className="font-mono font-medium">{c}</TableCell>
                {months.map((m) => {
                  const r = byKey.get(`${c}|${m}`);
                  const fallback = c === "USDT" && !r ? 1 : null;
                  return (
                    <TableCell key={m} className="text-right">
                      <FxCell
                        currency={c}
                        month={m}
                        rate={r?.rate_to_usd ?? fallback}
                        isManual={r?.is_manual === true}
                        autoRate={r?.auto_rate ?? null}
                        sampleCount={r?.sample_count ?? null}
                      />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Автозагрузка: ежедневно в 06:30 UTC GitHub Actions дёргает <code>/api/cron/fx-rates</code> (текущий и прошлый месяц). Кнопка выше — догрузить все месяцы с первой транзакции.
      </p>
    </div>
  );
}
