import type { ParsedStatement, ParsedTransaction, StatementParser } from "./types";
import { parseCsv } from "./csv";
import { parseAmount, parseDate, round2 } from "./values";

const COLS = ["Date", "Name", "Type", "Status", "Currency", "Gross", "Net", "Transaction ID", "Reference Txn ID", "Balance"] as const;
const BASE = "USD";
const HOLD = /account hold|reversal of general account hold/i;
const CONVERSION = /general currency conversion/i;
const CARD_FUNDING = /general card deposit|bank deposit to pp account/i;

type Row = {
  order: number;
  date: string;
  name: string;
  type: string;
  status: string;
  currency: string;
  net: number;
  id: string;
  ref: string;
  item: string;
  balance: number | null;
};

export function isPaypalTable(rows: string[][]): boolean {
  const head = rows[0]?.map((c) => c.trim().replace(/^﻿/, "")) ?? [];
  return COLS.every((c) => head.includes(c));
}

/**
 * PayPal «Activity download» CSV. A foreign-currency payment comes with two
 * «General Currency Conversion» rows pointing at it (Reference Txn ID); the
 * expense is what left the USD balance. A purchase funded by a card
 * («General Card Deposit») nets to zero in USD and is skipped — the card
 * statement carries it. Authorisation holds and their reversals are skipped.
 */
export function mapPaypal(rows: string[][]): ParsedStatement {
  const head = rows[0].map((c) => c.trim().replace(/^﻿/, ""));
  const at = (r: string[], name: string) => (r[head.indexOf(name)] ?? "").trim();
  const raw = rows.slice(1).filter((r) => r.some((c) => c.trim()));
  const dayFirst = raw.some((r) => +(at(r, "Date").split("/")[0] ?? 0) > 12);
  const items: Row[] = [];
  raw.forEach((r, order) => {
    const date = parseDate(at(r, "Date"), dayFirst);
    const net = parseAmount(at(r, "Net"));
    if (!date || net === null) return;
    items.push({
      order,
      date,
      name: at(r, "Name"),
      type: at(r, "Type"),
      status: at(r, "Status"),
      currency: at(r, "Currency").toUpperCase(),
      net,
      id: at(r, "Transaction ID"),
      ref: at(r, "Reference Txn ID"),
      item: at(r, "Item Title") || at(r, "Subject"),
      balance: parseAmount(at(r, "Balance")),
    });
  });

  const linked = new Map<string, Row[]>();
  for (const it of items) {
    if (!it.ref || !(CONVERSION.test(it.type) || CARD_FUNDING.test(it.type))) continue;
    linked.set(it.ref, [...(linked.get(it.ref) ?? []), it]);
  }

  const warnings: string[] = [];
  const txs: Array<{ order: number; tx: ParsedTransaction }> = [];
  let holds = 0;
  let cardPaid = 0;
  const unconverted: string[] = [];
  for (const it of items) {
    if (CONVERSION.test(it.type) || CARD_FUNDING.test(it.type)) continue;
    if (HOLD.test(it.type) || it.status.toLowerCase() !== "completed") {
      holds++;
      continue;
    }
    const group = linked.get(it.id) ?? [];
    const usdRows = [it, ...group].filter((r) => r.currency === BASE);
    const usd = round2(usdRows.reduce((s, r) => s + r.net, 0));
    if (it.currency !== BASE && usdRows.length === 0) {
      unconverted.push(`${it.name || it.type} ${it.net} ${it.currency}`);
      continue;
    }
    if (usd === 0) {
      if (group.some((r) => CARD_FUNDING.test(r.type))) cardPaid++;
      continue;
    }
    const last = usdRows.reduce((a, b) => (b.order > a.order ? b : a));
    const foreign = it.currency !== BASE ? ` (${Math.abs(it.net).toFixed(2)} ${it.currency})` : "";
    txs.push({
      order: it.order,
      tx: {
        tx_date: it.date,
        amount: Math.abs(usd),
        direction: usd < 0 ? "expense" : "income",
        description: ["PayPal", it.name || it.type, it.item].filter(Boolean).join(" · ") + foreign,
        counterparty: it.name || null,
        operation_ref: it.id || null,
        balance_after: last.balance,
      },
    });
  }
  if (cardPaid) warnings.push(`${cardPaid} покупок оплачены картой через PayPal — пропущены, расход берётся из выписки карты`);
  if (holds) warnings.push(`Пропущено холдов и их отмен: ${holds} (в сумме ноль)`);
  if (unconverted.length) warnings.push(`Нет конвертации в USD, пропущено: ${unconverted.join("; ")}`);

  const usdBalances = items.filter((r) => r.currency === BASE && r.balance !== null);
  const newest = usdBalances.reduce<Row | null>((a, b) => (!a || b.order > a.order ? b : a), null);
  const dates = items.map((i) => i.date).sort();
  return {
    transactions: txs.sort((a, b) => a.order - b.order).map((t) => t.tx),
    period_from: dates[0] ?? null,
    period_to: dates[dates.length - 1] ?? null,
    closing_balance: newest?.balance ?? null,
    warnings,
    currencies: [BASE],
  };
}

export const paypalCsv: StatementParser = {
  id: "paypal_csv",
  label: "PayPal — CSV «Activity» (сумма в USD после конвертации, оплаты картой и холды пропускаются)",
  accepts: ["csv"],
  async parse({ bytes }) {
    const rows = parseCsv(new TextDecoder("utf-8").decode(bytes));
    if (!isPaypalTable(rows)) {
      return { transactions: [], period_from: null, period_to: null, closing_balance: null, warnings: ["Не похоже на CSV «Activity» из PayPal"] };
    }
    return mapPaypal(rows);
  },
};
