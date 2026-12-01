import { PDFParse } from "pdf-parse";
import type { ParsedTransaction, StatementParser } from "./types";
import { parseAmount, parseDate, round2 } from "./values";

const DATE_RE = /^(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Za-z]{3}\.? \d{1,2},? \d{4})\s+/;
const MONEY_RE = /-?\(?\$?\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})\)?(?:\s?(?:CR|DR))?/g;

const AMT = String.raw`[+-]?(?:\d{1,3}(?:[ ,]\d{3})+|\d+)[.,]\d{2}`;
const REF = String.raw`(?=[A-Za-z0-9]*[A-Za-z])(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{8,}`;
const AMOUNT_LINE = new RegExp(String.raw`^(?:(${REF})\s)?(${AMT})(?: (${AMT}))?$`);
const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)`;
const TAIL_AMOUNT = String.raw`[+-]${NUM}(?:\.\d{1,2})?|${NUM}\.\d{1,2}|\d{1,3}(?:,\d{3})+`;
const TAIL_BALANCE = String.raw`-?(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{1,2})`;
const TAIL_LINE = new RegExp(String.raw`^(.*?)\s(${TAIL_AMOUNT})\s+(${TAIL_BALANCE})$`);
const LEAD_REF = new RegExp(String.raw`^(${REF})\s+`);
const OPENING_LINE = new RegExp(String.raw`^(?:Opening Balance|Saldo początkowe|Входящий остаток)\s+(${AMT})$`, "i");
const CLOSING_LINE = new RegExp(String.raw`^(?:Closing Balance|Saldo końcowe|Исходящий остаток)\s+(${AMT})$`, "i");
const VALUE_DATE = /^\d{4}-\d{2}-\d{2}\s+/;
const FIELD_END = String.raw`(?=\s+(?:Adres \S+|Tytuł|Rachunek \S+|Nazwa i nr \S+|Symbol \S+|Okres \S+)\s*:|$)`;

/**
 * Multi-line operation (PKO BP, Mashreq): a date line without money, text
 * lines, then a line of "[reference] amount [balance]". Stops at the next
 * date line.
 */
function readBlock(lines: string[], start: number, head: string) {
  const parts = [head.replace(VALUE_DATE, "")];
  for (let j = start + 1; j < lines.length && j <= start + 30; j++) {
    if (DATE_RE.test(lines[j])) return null;
    const am = lines[j].match(AMOUNT_LINE);
    if (am) {
      const text = parts.join(" ").replace(/\s+/g, " ").trim();
      const name = text.match(new RegExp(String.raw`Nazwa (?:odbiorcy|nadawcy)\s*:\s*(.+?)` + FIELD_END));
      const title = text.match(/Tytuł\s*:\s*(.+)$/);
      return {
        end: j,
        ref: am[1] ?? null,
        amount: am[2],
        balance: am[3] ?? null,
        counterparty: name ? name[1].trim() : null,
        description: (title ? title[1] : text).trim() || text,
      };
    }
    parts.push(lines[j]);
  }
  return null;
}

/** Slash dates in the document: day-first if any first part is above 12, month-first if any second part is. */
function detectDayFirst(lines: string[]): boolean {
  let dayFirst = false;
  for (const l of lines) {
    const m = l.match(/^(\d{1,2})\/(\d{1,2})\/\d{2,4}\s/);
    if (!m) continue;
    if (+m[2] > 12) return false;
    if (+m[1] > 12) dayFirst = true;
  }
  return dayFirst;
}

/** Unsigned amount: income if the running balance grew by it, expense if it fell. */
function directionFromBalance(prev: number | null, amount: number, balance: number | null): "expense" | "income" | null {
  if (prev === null || balance === null) return null;
  if (Math.abs(prev + amount - balance) < 0.005) return "income";
  if (Math.abs(prev - amount - balance) < 0.005) return "expense";
  return null;
}

/**
 * Text-layer PDF: a line that starts with a date and ends with one or two
 * money tokens is a transaction (last token = running balance when two are
 * present); a date line without money opens a multi-line block. Scanned
 * PDFs without a text layer yield nothing.
 */
export const genericPdf: StatementParser = {
  id: "generic_pdf",
  label: "PDF — универсальный (дата … сумма [баланс], в т.ч. многострочные PKO BP, Mashreq)",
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
    let prevBalance: number | null = null;
    let closingLine: number | null = null;
    let unsure = 0;
    const dayFirst = detectDayFirst(lines);
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const open = line.match(OPENING_LINE);
      if (open) prevBalance = parseAmount(open[1]);
      const close = line.match(CLOSING_LINE);
      if (close) closingLine = parseAmount(close[1]);
      const dm = line.match(DATE_RE);
      if (!dm) continue;
      const date = parseDate(dm[1], dayFirst);
      if (!date) continue;
      const rest = line.slice(dm[0].length);
      const tail = rest.match(TAIL_LINE);
      if (tail) {
        const ref = tail[1].match(LEAD_REF);
        const description = (ref ? tail[1].slice(ref[0].length) : tail[1]).trim().replace(/\s[-–]\s*$/, "");
        const signed = parseAmount(tail[2].replace(/,/g, ""));
        const balance = parseAmount(tail[3].replace(/,/g, ""));
        if (signed !== null && signed !== 0 && description) {
          let direction: "expense" | "income" = signed < 0 ? "expense" : "income";
          if (!/^[+-]/.test(tail[2])) direction = directionFromBalance(prevBalance, Math.abs(signed), balance) ?? direction;
          if (balance !== null) {
            hasBalance = true;
            prevBalance = balance;
          }
          txs.push({
            tx_date: date,
            amount: round2(Math.abs(signed)),
            direction,
            description,
            counterparty: null,
            operation_ref: ref ? ref[1] : null,
            balance_after: balance,
          });
          continue;
        }
      }
      const money = [...rest.matchAll(MONEY_RE)].map((m) => ({ raw: m[0], index: m.index ?? 0 }));
      if (money.length === 0) {
        const block = readBlock(lines, li, rest);
        if (!block) continue;
        li = block.end;
        const signed = parseAmount(block.amount);
        if (signed === null || signed === 0) continue;
        const balance = block.balance ? parseAmount(block.balance) : null;
        if (balance !== null) hasBalance = true;
        let direction: "expense" | "income" = signed < 0 ? "expense" : "income";
        if (!/^[+-]/.test(block.amount)) {
          const byBalance = directionFromBalance(prevBalance, Math.abs(signed), balance);
          if (byBalance) direction = byBalance;
          else {
            direction = "expense";
            unsure++;
          }
        }
        if (balance !== null) prevBalance = balance;
        txs.push({
          tx_date: date,
          amount: round2(Math.abs(signed)),
          direction,
          description: block.description,
          counterparty: block.counterparty,
          operation_ref: block.ref,
          balance_after: balance,
        });
        continue;
      }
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
    if (unsure > 0) warnings.push(`У ${unsure} операций без знака не удалось понять приход/расход по остатку — записаны как расход, проверь`);
    if (txs.length === 0) warnings.push("Не нашёл строк вида «дата … сумма» — возможно, PDF без текстового слоя");
    if (!hasBalance) warnings.push("В строках нет колонки баланса — остаток придётся ввести вручную");
    const dates = txs.map((t) => t.tx_date).sort();
    const period_to = dates[dates.length - 1] ?? null;
    const ascending = txs.length > 0 && txs[0].tx_date <= txs[txs.length - 1].tx_date;
    const ordered = ascending ? [...txs].reverse() : txs;
    const lastWithBalance = ordered.find((t) => t.balance_after !== null && t.tx_date === period_to);
    return {
      transactions: txs,
      period_from: dates[0] ?? null,
      period_to,
      closing_balance: closingLine ?? lastWithBalance?.balance_after ?? null,
      warnings,
    };
  },
};
