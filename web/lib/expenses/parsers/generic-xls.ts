import type { StatementParser } from "./types";
import { mapTable } from "./table";
import { readXlsFirstSheet } from "./xls-biff";

export const genericXls: StatementParser = {
  id: "generic_xls",
  label: "XLS (Excel 97–2003) — универсальный (PKO BP: Data operacji / Kwota / Saldo)",
  accepts: ["xls"],
  async parse({ bytes }) {
    const rows = readXlsFirstSheet(bytes);
    if (!rows) {
      return {
        transactions: [],
        period_from: null,
        period_to: null,
        closing_balance: null,
        warnings: ["Не похоже на файл Excel 97–2003 — сохрани выписку как .xlsx или .csv"],
      };
    }
    return mapTable(rows);
  },
};
