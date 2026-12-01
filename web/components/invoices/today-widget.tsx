"use client";

import {
  markDocumentReminderReceived,
  markInvoiceTemplateDone,
} from "@/app/(protected)/invoices/_actions";
import { useHideable } from "@/lib/use-hideable";
import type {
  InvoiceTemplate,
  DocumentReminder,
} from "@/lib/schemas";
import type { ProjectOption } from "./invoice-template-dialog";
import { InvoiceDialog } from "./invoice-dialog";
import { intervalStepDays, cyclesPerMonth } from "@/lib/calc";

type Project = { id: string; name: string };

export type TodayIssueItem = {
  kind: "template";
  template: InvoiceTemplate;
  daysUntil: number;
};

export type TodayDocumentItem = {
  kind: "document";
  reminder: DocumentReminder;
  daysLate: number;
};

export function TodayWidget({
  toIssue,
  documents,
  projects,
  projectOptions,
}: {
  toIssue: TodayIssueItem[];
  documents: TodayDocumentItem[];
  projects: Map<string, Project>;
  projectOptions: ProjectOption[];
}) {
  const isEmpty = toIssue.length === 0 && documents.length === 0;
  if (isEmpty) {
    return (
      <div className="rounded-md border border-good/30 bg-good/5 p-4">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-good">
          <span>✓</span>
          <span>Ничего срочного на сегодня</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-border bg-card p-4 space-y-4">
      <h2 className="font-display text-lg tracking-wide leading-none">
        🔔 К действию
      </h2>

      {toIssue.length > 0 ? (
        <section>
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-amber-600 dark:text-amber-400 mb-2">
            К выставлению · {toIssue.length}
          </div>
          <ul className="space-y-1.5">
            {toIssue.map((it) => (
              <IssueRow
                key={it.template.id}
                item={it}
                project={projects.get(it.template.project_id)}
                projectOptions={projectOptions}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {documents.length > 0 ? (
        <section>
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-sky-600 dark:text-sky-400 mb-2">
            Ждём Credit Note HAYS · {documents.length}
          </div>
          <ul className="space-y-1.5">
            {documents.map((it) => (
              <DocumentRow
                key={it.reminder.id}
                item={it}
                project={projects.get(it.reminder.project_id)}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function IssueRow({
  item,
  project,
  projectOptions,
}: {
  item: TodayIssueItem;
  project?: Project;
  projectOptions: ProjectOption[];
}) {
  const { hidden, dismiss } = useHideable();
  if (hidden) return null;

  const opt = projectOptions.find((p) => p.id === item.template.project_id);
  const suggested = opt?.next_invoice_number ?? "";
  // Interval schedules (weekly/biweekly) advance by issuing an invoice, so
  // the "✓ Готово" marker doesn't apply; and their per-cycle amount is the
  // monthly figure ÷ cycles-per-month.
  const isInterval = intervalStepDays(item.template.frequency) != null;
  // Live run-rate from Projects. The schedule's stored amount is only the
  // snapshot taken when it was last saved, so it goes stale the moment a
  // rate or load changes; it stays as the fallback for a team of nobody.
  const monthly = opt?.planned_monthly || item.template.amount;
  const shownAmount = isInterval
    ? monthly / cyclesPerMonth(item.template.frequency)
    : monthly;
  const missed = item.daysUntil < 0;
  const when = missed
    ? `${-item.daysUntil} дн. назад`
    : item.daysUntil === 0
      ? "сегодня"
      : `через ${item.daysUntil} дн.`;
  return (
    <li
      className={`flex items-center justify-between gap-3 flex-wrap py-1 border-b border-border/30 last:border-b-0 ${
        missed ? "bg-destructive/5 -mx-1 px-1 rounded" : ""
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-sm flex items-center gap-1.5 flex-wrap">
          {missed ? (
            <span
              className="text-destructive text-base leading-none"
              aria-hidden
              title="Ты пропустила эту дату"
            >
              ❗
            </span>
          ) : null}
          <span className="font-mono text-muted-foreground">{suggested}</span>
          <span className="font-medium">{project?.name ?? "—"}</span>
          <span
            className={
              missed ? "text-destructive" : "text-muted-foreground"
            }
          >
            — выставить {when}
          </span>
        </div>
        <div className="font-mono text-[10px] text-muted-foreground">
          {item.template.client_name} · {item.template.currency}{" "}
          {formatAmount(shownAmount)}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <InvoiceDialog
          projects={projectOptions}
          defaultProjectId={item.template.project_id}
          trigger={
            <button
              type="button"
              className="rounded border border-primary/40 bg-primary/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-primary hover:bg-primary/20 transition"
            >
              + Создать
            </button>
          }
        />
        {!isInterval ? (
          <form
            action={() =>
              dismiss(
                () => markInvoiceTemplateDone(item.template.id),
                "Не сохранилось",
              )
            }
          >
            <button
              type="submit"
              className="rounded border border-good/40 bg-good/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-good hover:bg-good/20 transition"
              title="Отметить как выполненную — исчезнет до следующего месяца"
            >
              ✓ Готово
            </button>
          </form>
        ) : null}
      </div>
    </li>
  );
}

function DocumentRow({
  item,
  project,
}: {
  item: TodayDocumentItem;
  project?: Project;
}) {
  const { hidden, dismiss } = useHideable();
  if (hidden) return null;
  return (
    <li className="flex items-center justify-between gap-3 flex-wrap py-1 border-b border-border/30 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm">
          <span className="font-medium">{item.reminder.name}</span>
          <span className="text-muted-foreground"> — </span>
          <span className="text-muted-foreground">{project?.name ?? "—"}</span>{" "}
          <span className="text-sky-600 dark:text-sky-400">
            {item.daysLate === 0
              ? "ждали к сегодня"
              : `просрочка ${item.daysLate} дн.`}
          </span>
        </div>
        {item.reminder.description ? (
          <div className="font-mono text-[10px] text-muted-foreground">
            {item.reminder.description}
          </div>
        ) : null}
      </div>
      <form
        action={() =>
          dismiss(
            () => markDocumentReminderReceived(item.reminder.id),
            "Не сохранилось",
          )
        }
      >
        <button
          type="submit"
          className="rounded border border-good/40 bg-good/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-good hover:bg-good/20 transition"
        >
          ✓ Получен
        </button>
      </form>
    </li>
  );
}

function formatAmount(v: number): string {
  return v.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}
