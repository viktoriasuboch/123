import Link from "next/link";
import { listExpAccounts, countExpTransactions } from "@/lib/data/expenses";

export const dynamic = "force-dynamic";

type Section = {
  href: string;
  title: string;
  description: string;
  stage: number;
};

const SECTIONS: Section[] = [
  { href: "/expenses/dashboard", title: "Дашборд", description: "Категории × месяцы в USD, drill-down", stage: 4 },
  { href: "/expenses/transactions", title: "Транзакции", description: "Список, фильтры, категория и комментарий", stage: 3 },
  { href: "/expenses/accounts", title: "Счета", description: "Справочник счетов и загрузка выписок", stage: 2 },
  { href: "/expenses/categories", title: "Категории", description: "Дерево категория → подкатегория", stage: 3 },
  { href: "/expenses/rules", title: "Правила", description: "Автокатегоризация и очередь «Без категории»", stage: 3 },
  { href: "/expenses/fx", title: "Курсы", description: "Среднемесячные курсы к USD", stage: 5 },
  { href: "/expenses/balances", title: "Балансы", description: "Остатки счёт × месяц", stage: 5 },
  { href: "/expenses/staff", title: "Штат", description: "Сотрудники и фрилансеры, gross в месяц", stage: 7 },
  { href: "/expenses/forecast", title: "Прогноз", description: "Прогноз по категориям, план/факт", stage: 7 },
];

const READY_STAGE = 7;

export default async function ExpensesPage() {
  const [accounts, txCount] = await Promise.all([
    listExpAccounts(),
    countExpTransactions(),
  ]);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-primary tracking-wider">
            EXPENSES
          </h1>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground mt-1">
            Счета · Выписки · Категории · Курсы · Прогноз
          </p>
        </div>
        <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
          Счетов: {accounts.length} · Транзакций: {txCount}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map((s) => {
          const ready = s.stage <= READY_STAGE;
          const body = (
            <>
              <span
                className={`absolute top-4 right-4 size-2 rounded-full ${ready ? "bg-good" : "bg-warn"}`}
                aria-hidden
              />
              <div className="font-display text-2xl tracking-wider text-foreground group-hover:text-primary transition leading-tight">
                {s.title}
              </div>
              <div className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground leading-relaxed">
                {s.description}
              </div>
              {!ready ? (
                <div className="mt-3 font-mono text-[10px] uppercase tracking-[0.15em] text-warn">
                  Этап {s.stage}
                </div>
              ) : null}
            </>
          );
          const className = `group relative block rounded-md border bg-card p-6 transition ${ready ? "hover:border-primary/60 hover:bg-card/80" : "opacity-70"}`;
          return ready ? (
            <Link key={s.href} href={s.href} className={className}>
              {body}
            </Link>
          ) : (
            <div key={s.href} className={className}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
