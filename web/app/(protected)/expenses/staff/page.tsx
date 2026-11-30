import { SettingsNav } from "@/components/expenses/settings-nav";
import { StaffDialog } from "@/components/expenses/staff-dialog";
import { StaffImportDialog } from "@/components/expenses/staff-import-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listDevRegistryCandidates, listExpStaff, listFxRates } from "@/lib/data/expenses";
import { fxTable } from "@/lib/expenses/analytics";
import { payrollForMonth } from "@/lib/expenses/forecast";
import { fmtAmount } from "@/lib/expenses/format";
import { addMonths, currentMonthKey, shortMonthLabel } from "@/lib/expenses/months";
import { LEGAL_ENTITY_LABEL } from "@/lib/schemas";
import { fmtDate, fmtMoney } from "@/lib/calc";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const now = currentMonthKey();
  const [staff, candidates, rates] = await Promise.all([
    listExpStaff(),
    listDevRegistryCandidates(),
    listFxRates(addMonths(now, -13), now),
  ]);
  const fx = fxTable(rates);
  const today = new Date().toISOString().slice(0, 10);
  const thisMonth = payrollForMonth(staff, now, fx);
  const nextMonth = payrollForMonth(staff, addMonths(now, 1), fx);
  const active = staff.filter((s) => s.start_date <= today && (!s.end_date || s.end_date >= today));
  const leaving = staff.filter((s) => s.end_date && s.end_date >= today);
  const byEntity = new Map<string, number>();
  for (const l of thisMonth.lines) {
    const e = l.person.legal_entity;
    byEntity.set(e, (byEntity.get(e) ?? 0) + (l.usd ?? 0));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">ШТАТ</h1>
          <SettingsNav />
        </div>
        <div className="flex flex-wrap gap-2">
          <StaffImportDialog candidates={candidates} defaultStart={`${now}-01`} />
          <StaffDialog trigger={<Button size="sm" className="font-mono text-[10px] uppercase tracking-[0.15em]">+ Сотрудник</Button>} />
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="В штате сейчас" value={String(active.length)} sub={`${active.filter((s) => s.employment_type === "staff").length} штат · ${active.filter((s) => s.employment_type === "freelancer").length} фриланс`} />
        <Stat label={`ФОТ ${shortMonthLabel(now)}, USD`} value={fmtMoney(thisMonth.usd)} sub={thisMonth.missingFx.length ? `нет курса: ${thisMonth.missingFx.join(", ")}` : "pro-rata по дням"} />
        <Stat label={`ФОТ ${shortMonthLabel(addMonths(now, 1))}, USD`} value={fmtMoney(nextMonth.usd)} sub={leaving.length ? `уходят: ${leaving.length}` : "с учётом дат увольнения"} />
        <div className="rounded-md border bg-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">По юрлицам, {shortMonthLabel(now)}</div>
          <ul className="mt-1 text-sm space-y-0.5">
            {[...byEntity.entries()].sort((a, b) => b[1] - a[1]).map(([e, v]) => (
              <li key={e} className="flex justify-between gap-2"><span className="truncate">{LEGAL_ENTITY_LABEL[e as keyof typeof LEGAL_ENTITY_LABEL] ?? e}</span><span className="font-mono">{fmtMoney(v)}</span></li>
            ))}
            {byEntity.size === 0 ? <li className="text-muted-foreground">—</li> : null}
          </ul>
        </div>
      </section>

      {staff.length === 0 ? (
        <p className="text-sm text-muted-foreground">Штат пуст. Добавь людей вручную или импортируй разработчиков из Projects.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Имя</TableHead>
              <TableHead>Тип</TableHead>
              <TableHead>Юрлицо</TableHead>
              <TableHead className="text-right">Gross / мес</TableHead>
              <TableHead className="text-right">≈ USD</TableHead>
              <TableHead>Начало</TableHead>
              <TableHead>Увольнение</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((s) => {
              const ended = !!s.end_date && s.end_date < today;
              const future = s.start_date > today;
              const line = thisMonth.lines.find((l) => l.person.id === s.id);
              return (
                <TableRow key={s.id} className={ended ? "opacity-50" : ""}>
                  <TableCell>
                    <span className="font-medium">{s.person_name}</span>
                    {s.dev_name ? <div className="text-[10px] text-muted-foreground">реестр: {s.dev_name}</div> : null}
                  </TableCell>
                  <TableCell>{s.employment_type === "staff" ? "Штат" : "Фрилансер"}</TableCell>
                  <TableCell className="text-xs">{LEGAL_ENTITY_LABEL[s.legal_entity]}</TableCell>
                  <TableCell className="text-right font-mono whitespace-nowrap">{fmtAmount(s.gross_monthly, s.currency)}</TableCell>
                  <TableCell className="text-right font-mono whitespace-nowrap text-muted-foreground">{line?.usd != null ? fmtMoney(line.usd) : "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(s.start_date)}{future ? <Badge variant="outline" className="ml-1">с будущего</Badge> : null}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {s.end_date ? <>{fmtDate(s.end_date)} {ended ? <Badge variant="secondary">ушёл</Badge> : <Badge variant="outline" className="text-warn">уходит</Badge>}</> : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <StaffDialog person={s} trigger={<Button size="sm" variant="ghost">Изменить</Button>} />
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

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border bg-card p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label}</div>
      <div className="font-display text-3xl mt-1">{value}</div>
      {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}
