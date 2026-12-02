import type { ParsedStatement, ParsedTransaction } from "./types";
import { parseAmount, parseDate, round2 } from "./values";

type Col = "date" | "amount" | "debit" | "credit" | "description" | "counterparty" | "payer" | "ref" | "balance" | "type" | "currency";

const HEADERS: Array<[Col, RegExp]> = [
  ["date", /^(transaction |posting |posted |value |booking |operation )?date$|^date (posted|of transaction)$|^data( operacji| księgowania)?$|^дата( операции)?$/i],
  ["debit", /^(debit|withdrawals?|money out|paid out|outflow|obciążenia|дебет|расход)$/i],
  ["credit", /^(credit|deposits?|money in|paid in|inflow|uznania|кредит|приход|поступление)$/i],
  ["amount", /^(amount|transaction amount|sum|kwota|сумма)$/i],
  ["description", /^(description|details|memo|narrative|transaction details|transaction description|tytuł|tytuł operacji|opis|opis transakcji|описание|назначение)$/i],
  ["counterparty", /^(payee|merchant|counterparty|name|beneficiary|payer\/payee|nadawca\/odbiorca|odbiorca|nazwa odbiorcy|nazwa kontrahenta|контрагент|корреспондент)$/i],
  ["payer", /^(payer|nadawca|nazwa nadawcy)$/i],
  ["ref", /^(reference|transaction id|transaction reference|id|ref|check number|check #|номер операции|№ док-та|№ документа|номер документа|nr transakcji)$/i],
  ["balance", /^(balance|running balance|running bal\.?|closing balance|saldo|saldo po transakcji|остаток)$/i],
  ["type", /^(type|transaction type|credit\/debit|typ)$/i],
  ["currency", /^(currency|ccy|waluta|валюта)$/i],
];

function classify(header: string): Col | null {
  const h = header.trim().replace(/\s+/g, " ").replace(/\s*\(.*\)$/, "");
  for (const [col, re] of HEADERS) if (re.test(h)) return col;
  return null;
}

function findHeader(rows: string[][]): { index: number; cols: Map<Col, number> } | null {
  const limit = Math.min(rows.length, 30);
  for (let i = 0; i < limit; i++) {
    const cols = new Map<Col, number>();
    rows[i].forEach((cell, j) => {
      const c = classify(cell);
      if (!c) return;
      const exact = cell.trim().toLowerCase() === c;
      if (!cols.has(c) || exact) cols.set(c, j);
    });
    const hasAmount = cols.has("amount") || cols.has("debit") || cols.has("credit");
    if (cols.has("date") && hasAmount) return { index: i, cols };
  }
  return null;
}

function guessDayFirst(rows: string[][], dateCol: number): boolean {
  let firstOver12 = 0;
  let secondOver12 = 0;
  for (const r of rows) {
    const m = (r[dateCol] ?? "").trim().match(/^(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) firstOver12++;
    if (+m[2] > 12) secondOver12++;
  }
  return firstOver12 > 0 && secondOver12 === 0;
}

const cell = (r: string[], i: number | undefined) =>
  i === undefined ? "" : (r[i] ?? "").trim();

const CURRENCY_LABEL = /^(account currency|currency|валюта|валюта счета|waluta|waluta rachunku)$/i;
const ISO = /^[A-Z]{3}$/;

/** Currency the summary above the header declares («Account Currency | USD», «Валюта | BYN»). */
function currencyFromSummary(rows: string[][]): string | null {
  for (const r of rows) {
    const at = r.findIndex((c) => CURRENCY_LABEL.test(c.trim()));
    if (at < 0) continue;
    const code = r.slice(at + 1).map((c) => c.trim().toUpperCase()).find((c) => ISO.test(c));
    if (code) return code;
  }
  return null;
}

const CLOSING_LABEL = /^(остаток на конец|исходящий остаток|closing balance|ending balance|saldo końcowe)/i;

function closingFromSummary(rows: string[][]): number | null {
  for (const r of rows) {
    const at = r.findIndex((c) => CLOSING_LABEL.test(c.trim()));
    if (at < 0) continue;
    for (const c of r.slice(at + 1)) {
      if (CLOSING_LABEL.test(c.trim())) continue;
      const v = parseAmount(c);
      if (v !== null) return v;
    }
  }
  return null;
}

/**
 * Turn a header + rows matrix (CSV or spreadsheet) into a statement. The
 * header row is found by recognised column names; amounts come from one
 * signed column or a debit/credit pair; the closing balance is the
 * balance cell of the latest row, or the "closing balance" line of the
 * summary above the header (Alfa-Bank BY).
 */
export function mapTable(rows: string[][]): ParsedStatement {
  const warnings: string[] = [];
  const head = findHeader(rows);
  if (!head) {
    return {
      transactions: [],
      period_from: null,
      period_to: null,
      closing_balance: null,
      warnings: ["Не нашёл строку заголовков с датой и суммой"],
    };
  }
  const { cols } = head;
  const body = rows.slice(head.index + 1);
  const dayFirst = guessDayFirst(body, cols.get("date")!);
  const txs: Array<ParsedTransaction & { order: number }> = [];
  let zeroRows = 0;
  body.forEach((r, idx) => {
    const date = parseDate(cell(r, cols.get("date")), dayFirst);
    if (!date) {
      if (r.some((c) => c.trim())) warnings.push(`Строка ${head.index + idx + 2}: нет даты, пропущена`);
      return;
    }
    const rawDescription = cell(r, cols.get("description"));
    if (/^(beginning|ending|opening|closing) balance\b/i.test(rawDescription)) return;
    let signed: number | null = null;
    if (cols.has("amount")) {
      signed = parseAmount(cell(r, cols.get("amount")));
      const type = cell(r, cols.get("type")).toLowerCase();
      if (signed !== null && signed > 0 && /debit|withdrawal|расход|obciążenie/.test(type)) signed = -signed;
    } else {
      const debit = parseAmount(cell(r, cols.get("debit")));
      const credit = parseAmount(cell(r, cols.get("credit")));
      if (debit !== null && debit !== 0) signed = -Math.abs(debit);
      else if (credit !== null && credit !== 0) signed = Math.abs(credit);
    }
    if (signed === 0 || (signed === null && cell(r, cols.get("amount")) === "")) {
      zeroRows++;
      return;
    }
    if (signed === null) {
      warnings.push(`Строка ${head.index + idx + 2}: сумма не распознана, пропущена`);
      return;
    }
    const counterparty = cell(r, cols.get("counterparty")) || cell(r, cols.get("payer")) || null;
    const description =
      rawDescription.replace(/\s*\n\s*/g, " ").replace(/^Tytuł\s*:\s*/i, "") || counterparty || "";
    const ref = cell(r, cols.get("ref")) || null;
    const balance = cols.has("balance") ? parseAmount(cell(r, cols.get("balance"))) : null;
    txs.push({
      tx_date: date,
      amount: round2(Math.abs(signed)),
      direction: signed < 0 ? "expense" : "income",
      description,
      counterparty,
      operation_ref: ref,
      balance_after: balance,
      order: idx,
    });
  });
  if (zeroRows > 0) {
    warnings.push(`Пропущено строк с нулевой суммой: ${zeroRows} (например, отменённые банком комиссии)`);
  }
  if (txs.length === 0) {
    return { transactions: [], period_from: null, period_to: null, closing_balance: null, warnings };
  }
  const dates = txs.map((t) => t.tx_date).sort();
  const period_from = dates[0];
  const period_to = dates[dates.length - 1];
  let closing_balance: number | null = null;
  const withBalance = txs.filter((t) => t.balance_after !== null);
  if (withBalance.length > 0) {
    const ascending = txs[0].tx_date <= txs[txs.length - 1].tx_date;
    const latest = withBalance
      .filter((t) => t.tx_date === period_to)
      .sort((a, b) => (ascending ? b.order - a.order : a.order - b.order))[0];
    closing_balance = latest?.balance_after ?? null;
  }
  if (closing_balance === null) closing_balance = closingFromSummary(rows.slice(0, head.index));
  const currencies = new Set<string>();
  const declared = currencyFromSummary(rows.slice(0, head.index));
  if (declared) currencies.add(declared);
  if (cols.has("currency")) {
    for (const r of body) {
      const code = cell(r, cols.get("currency")).toUpperCase();
      if (ISO.test(code)) currencies.add(code);
    }
  }
  return {
    currencies: [...currencies],
    transactions: txs.map((t) => {
      const { order: _order, ...rest } = t;
      void _order;
      return rest;
    }),
    period_from,
    period_to,
    closing_balance,
    warnings,
  };
}
