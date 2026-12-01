import type {
  ParsedStatement,
  ParsedTransaction,
  StatementParser,
} from "./types";
import { parseCsv } from "./csv";
import { parseAmount, parseDate, round2 } from "./values";

const COLS = [
  "Date",
  "Transaction ID",
  "Transaction type",
  "Amount $",
] as const;

const KIND: Record<string, string> = {
  Hourly: "Hourly",
  "Fixed-price": "Fixed-price",
  Bonus: "Bonus",
  "Service Fee": "Service fee",
  Connects: "Connects",
  Subscription: "Membership",
  Withdrawal: "Withdrawal",
  "Withdrawal Fee": "Withdrawal fee",
};

type Row = {
  order: number;
  date: string;
  group: string;
  type: string;
  summary: string;
  details: string;
  desc2: string;
  client: string;
  ref: string;
  amount: number;
  balance: number | null;
};

export function isUpworkTable(rows: string[][]): boolean {
  const head = rows[0]?.map((c) => c.trim()) ?? [];
  return COLS.every((c) => head.includes(c));
}

/**
 * Upwork «Transactions» CSV, one file per profile. VAT rows are folded into
 * the fee they belong to (same Transaction ID). A group with a «Payment»
 * row was paid by card: that part comes from the card statement, so only
 * what the balance covered (group net) is kept; fully card-paid groups are
 * skipped.
 */
export function mapUpwork(rows: string[][]): ParsedStatement {
  const head = rows[0].map((c) => c.trim());
  const at = (r: string[], name: string) =>
    (r[head.indexOf(name)] ?? "").trim();
  const items: Row[] = [];
  rows.slice(1).forEach((r, order) => {
    if (r.every((c) => !c.trim())) return;
    const date = parseDate(at(r, "Date"));
    const amount = parseAmount(at(r, "Amount $"));
    if (!date || amount === null) return;
    items.push({
      order,
      date,
      group: at(r, "Transaction ID"),
      type: at(r, "Transaction type"),
      summary: at(r, "Transaction summary"),
      details: at(r, "Transaction summary details"),
      desc2: at(r, "Description 2"),
      client: at(r, "Client team"),
      ref: at(r, "Ref ID"),
      amount,
      balance: parseAmount(at(r, "Current balance $")),
    });
  });

  const groups = new Map<string, Row[]>();
  for (const it of items)
    groups.set(it.group, [...(groups.get(it.group) ?? []), it]);

  const warnings: string[] = [];
  const txs: Array<{ order: number; tx: ParsedTransaction }> = [];
  let cardPaid = 0;
  let partial = 0;
  const unknown = new Set<string>();
  for (const g of groups.values()) {
    const payment = g.filter((r) => r.type === "Payment");
    if (payment.length) {
      const net = round2(g.reduce((sum, r) => sum + r.amount, 0));
      const card = round2(payment.reduce((sum, r) => sum + r.amount, 0));
      if (net === 0) {
        cardPaid++;
        continue;
      }
      const head =
        g.find((r) => r.type !== "VAT" && r.type !== "Payment") ?? g[0];
      const last = g.reduce((a, b) => (b.order < a.order ? b : a));
      partial++;
      txs.push({
        order: last.order,
        tx: {
          tx_date: head.date,
          amount: Math.abs(net),
          direction: net < 0 ? "expense" : "income",
          description: `Upwork · ${KIND[head.type] ?? head.type} · ${head.summary} (с баланса; картой ${card.toFixed(2)})`,
          counterparty: head.client || null,
          operation_ref: head.ref || head.group || null,
          balance_after: last.balance,
        },
      });
      continue;
    }
    const vat = g.filter((r) => r.type === "VAT");
    const main = g.filter((r) => r.type !== "VAT");
    const vatTarget = main.find((r) => r.amount < 0) ?? null;
    for (const r of main) {
      const kind = KIND[r.type];
      if (!kind) unknown.add(r.type);
      const folded = r === vatTarget ? vat : [];
      const amount = round2(
        r.amount + folded.reduce((s, v) => s + v.amount, 0),
      );
      if (amount === 0) continue;
      const vatSum = round2(-folded.reduce((s, v) => s + v.amount, 0));
      const parts = [
        `Upwork · ${kind ?? r.type}`,
        r.summary,
        r.details,
        r.type === "Hourly" ? r.desc2 : "",
      ].filter(Boolean);
      const last = [r, ...folded].reduce((a, b) => (b.order < a.order ? b : a));
      txs.push({
        order: last.order,
        tx: {
          tx_date: r.date,
          amount: Math.abs(amount),
          direction: amount < 0 ? "expense" : "income",
          description:
            parts.join(" · ") +
            (vatSum ? ` (вкл. VAT ${vatSum.toFixed(2)})` : ""),
          counterparty:
            r.client ||
            (r.type.startsWith("Withdrawal") ? r.summary : null) ||
            null,
          operation_ref: r.ref || r.group || null,
          balance_after: last.balance,
        },
      });
    }
    if (vat.length && !vatTarget) {
      for (const v of vat) {
        txs.push({
          order: v.order,
          tx: {
            tx_date: v.date,
            amount: Math.abs(v.amount),
            direction: v.amount < 0 ? "expense" : "income",
            description: ["Upwork · VAT", v.summary]
              .filter(Boolean)
              .join(" · "),
            counterparty: v.client || null,
            operation_ref: v.ref || null,
            balance_after: v.balance,
          },
        });
      }
    }
  }
  if (partial)
    warnings.push(
      `${partial} покупок оплачены частично картой — в расход взята только часть с баланса Upwork`,
    );
  if (cardPaid)
    warnings.push(
      `${cardPaid} покупок оплачены картой — пропущены, расход берётся из выписки карты`,
    );
  if (unknown.size)
    warnings.push(
      `Незнакомые типы операций Upwork: ${[...unknown].join(", ")}`,
    );

  txs.sort((a, b) => a.order - b.order);
  const dates = items.map((i) => i.date).sort();
  const newest = items.reduce<Row | null>(
    (a, b) => (!a || b.order < a.order ? b : a),
    null,
  );
  return {
    transactions: txs.map((t) => t.tx),
    period_from: dates[0] ?? null,
    period_to: dates[dates.length - 1] ?? null,
    closing_balance: newest?.balance ?? null,
    warnings,
  };
}

export const upworkCsv: StatementParser = {
  id: "upwork_csv",
  label:
    "Upwork — CSV «Transactions» профиля (VAT к своей комиссии, оплаты картой пропускаются)",
  accepts: ["csv"],
  async parse({ bytes }) {
    const rows = parseCsv(new TextDecoder("utf-8").decode(bytes));
    if (!isUpworkTable(rows)) {
      return {
        transactions: [],
        period_from: null,
        period_to: null,
        closing_balance: null,
        warnings: ["Не похоже на CSV «Transactions» из Upwork"],
      };
    }
    return mapUpwork(rows);
  },
};
