import { PDFParse } from "pdf-parse";
import type { ParsedTransaction, StatementParser } from "./types";
import { parseAmount, parseDate, round2 } from "./values";

const DATE_RE = /^(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Za-z]{3}\.? \d{1,2},? \d{4})\s+/;
const MONEY_RE = /-?\(?\$?\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})\)?(?:\s?(?:CR|DR))?/g;

/**
 * Text-layer PDF: every line that starts with a date and ends with one or
 * two money tokens is a transaction (last token = running balance when two
 * are present). Scanned PDFs without a text layer yield nothing.
 */
export const genericPdf: StatementParser = {
  id: "generic_pdf",
  label: "PDF — универсальный (строка = дата … сумма [баланс])",
  accepts: ["pdf"],
  async parse({ bytes }) {
    const parser = new PDFParse({ data: bytes });
    let text = "";
    try {
      text = (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
    const warnings: string[] = [];
    const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const txs: ParsedTransaction[] = [];
    let hasBalance = false;
    for (const line of lines) {
      const dm = line.match(DATE_RE);
      if (!dm) continue;
      const date = parseDate(dm[1]);
      if (!date) continue;
      const rest = line.slice(dm[0].length);
      const money = [...rest.matchAll(MONEY_RE)].map((m) => ({ raw: m[0], index: m.index ?? 0 }));
      if (money.length === 0) continue;
      const last = money[money.length - 1];
      const prev = money.length >= 2 ? money[money.length - 2] : null;
      const descEnd = prev ? prev.index : last.index;
      const description = rest.slice(0, descEnd).trim().replace(/\s[-–]\s*$/, "");
      const amountRaw = prev ? prev.raw : last.raw;
      const balanceRaw = prev ? last.raw : null;
      const signed = parseAmount(amountRaw);
      if (signed === null || signed === 0 || !description) continue;
      const balance = balanceRaw ? parseAmount(balanceRaw) : null;
      if (balance !== null) hasBalance = true;
      txs.push({
        tx_date: date,
        amount: round2(Math.abs(signed)),
        direction: signed < 0 ? "expense" : "income",
        description,
        counterparty: null,
        operation_ref: null,
        balance_after: balance,
      });
    }
    if (txs.length === 0) warnings.push("Не нашёл строк вида «дата … сумма» — возможно, PDF без текстового слоя");
    if (!hasBalance) warnings.push("В строках нет колонки баланса — остаток придётся ввести вручную");
    const dates = txs.map((t) => t.tx_date).sort();
    const period_to = dates[dates.length - 1] ?? null;
    const lastWithBalance = [...txs].reverse().find((t) => t.balance_after !== null && t.tx_date === period_to);
    return {
      transactions: txs,
      period_from: dates[0] ?? null,
      period_to,
      closing_balance: lastWithBalance?.balance_after ?? null,
      warnings,
    };
  },
};
