import { SettingsNav } from "@/components/expenses/settings-nav";
import { RuleDialog } from "@/components/expenses/rule-dialog";
import { AutoPairButton, ReapplyRulesButton, RuleActiveToggle } from "@/components/expenses/rule-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { countUncategorized, listAllExpRules, listExpAccounts, listExpCategories } from "@/lib/data/expenses";
import { categoryLabelMap, categoryOptions } from "@/lib/expenses/categories";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const [rules, accounts, categories, uncategorized] = await Promise.all([
    listAllExpRules(),
    listExpAccounts(),
    listExpCategories(),
    countUncategorized(),
  ]);
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const catLabel = categoryLabelMap(categories);
  const catOptions = categoryOptions(categories);
  const accountOptions = accounts.map((a) => ({ id: a.id, name: a.name }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">ПРАВИЛА</h1>
          <SettingsNav />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/expenses/transactions" className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground">
            Без категории: {uncategorized}
          </Link>
          <ReapplyRulesButton />
          <AutoPairButton />
          <RuleDialog
            accounts={accountOptions}
            categories={catOptions}
            trigger={<Button size="sm" className="font-mono text-[10px] uppercase tracking-[0.15em]">+ Правило</Button>}
          />
        </div>
      </header>

      {rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Правил пока нет. Создай первое здесь или из очереди «Без категории»: назначь категорию и нажми «⚡ правило».
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Прио</TableHead>
              <TableHead>Правило</TableHead>
              <TableHead>Условия</TableHead>
              <TableHead>Результат</TableHead>
              <TableHead>Вкл</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.map((r) => {
              const conds: string[] = [];
              if (r.description_contains) conds.push(`описание ∋ «${r.description_contains}»`);
              if (r.counterparty_contains) conds.push(`контрагент ∋ «${r.counterparty_contains}»`);
              if (r.account_id) conds.push(`счёт: ${accountName.get(r.account_id) ?? "?"}`);
              if (r.direction) conds.push(r.direction === "expense" ? "расход" : "поступление");
              if (r.amount_min != null) conds.push(`≥ ${r.amount_min}`);
              if (r.amount_max != null) conds.push(`≤ ${r.amount_max}`);
              return (
                <TableRow key={r.id} className={r.is_active === false ? "opacity-50" : ""}>
                  <TableCell className="font-mono">{r.priority}</TableCell>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{conds.join(" · ") || "—"}</TableCell>
                  <TableCell className="space-x-1">
                    {r.category_id ? <Badge variant="outline">{catLabel.get(r.category_id) ?? "категория"}</Badge> : null}
                    {r.mark_internal ? <Badge variant="secondary">внутренний</Badge> : null}
                  </TableCell>
                  <TableCell><RuleActiveToggle id={r.id} active={r.is_active !== false} /></TableCell>
                  <TableCell className="text-right">
                    <RuleDialog rule={r} accounts={accountOptions} categories={catOptions} trigger={<Button size="sm" variant="ghost">Изменить</Button>} />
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
