import { SettingsNav } from "@/components/expenses/settings-nav";
import { CategoryDialog } from "@/components/expenses/category-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listExpCategories } from "@/lib/data/expenses";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await listExpCategories();
  const parents = categories.filter((c) => !c.parent_id);
  const parentOptions = parents.map((p) => ({ id: p.id, name: p.name }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-primary tracking-wider">КАТЕГОРИИ</h1>
          <SettingsNav />
        </div>
        <CategoryDialog
          parents={parentOptions}
          trigger={<Button size="sm" className="font-mono text-[10px] uppercase tracking-[0.15em]">+ Категория</Button>}
        />
      </header>

      {parents.length === 0 ? (
        <p className="text-sm text-muted-foreground">Категорий пока нет. Добавь верхний уровень, затем подкатегории.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {parents.map((p) => {
            const children = categories.filter((c) => c.parent_id === p.id);
            return (
              <section key={p.id} className={`rounded-md border bg-card p-4 space-y-3 ${p.is_active === false ? "opacity-50" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xl tracking-wide">{p.name}</span>
                    {p.is_payroll ? <Badge variant="secondary">ФОТ</Badge> : null}
                    {p.default_amortize_months ? <Badge variant="outline">разноска {p.default_amortize_months} мес</Badge> : null}
                    {p.excluded_from_expenses ? <Badge variant="outline">не в расходах</Badge> : null}
                    {p.statement_share != null ? <Badge variant="outline">из выписок {fmtShare(p.statement_share)}</Badge> : null}
                    {p.is_active === false ? <Badge variant="outline">неактивна</Badge> : null}
                  </div>
                  <div className="flex gap-1">
                    <CategoryDialog category={p} parents={parentOptions} trigger={<Button size="sm" variant="ghost">Изменить</Button>} />
                    <CategoryDialog parents={parentOptions} defaultParentId={p.id} trigger={<Button size="sm" variant="outline">+ Под</Button>} />
                  </div>
                </div>
                {children.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Без подкатегорий — транзакции относятся прямо к категории.</p>
                ) : (
                  <ul className="space-y-1">
                    {children.map((c) => (
                      <li key={c.id} className={`flex items-center justify-between gap-2 text-sm ${c.is_active === false ? "opacity-50" : ""}`}>
                        <span className="flex items-center gap-2">
                          <span className="text-muted-foreground">›</span> {c.name}
                          {c.is_payroll ? <Badge variant="secondary">ФОТ</Badge> : null}
                          {c.default_amortize_months ? <Badge variant="outline">разноска {c.default_amortize_months} мес</Badge> : null}
                          {c.excluded_from_expenses ? <Badge variant="outline">не в расходах</Badge> : null}
                          {c.statement_share != null ? <Badge variant="outline">из выписок {fmtShare(c.statement_share)}</Badge> : null}
                        </span>
                        <CategoryDialog category={c} parents={parentOptions} trigger={<Button size="sm" variant="ghost">Изменить</Button>} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function fmtShare(n: number): string {
  return `${Math.round(n * 1000) / 10}%`;
}
