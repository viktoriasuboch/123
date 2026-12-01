import ExcelJS from "exceljs";
import type { StatementParser } from "./types";
import { mapTable } from "./table";

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("error" in v) return "";
    return String(v);
  }
  return String(v);
}

export const genericXlsx: StatementParser = {
  id: "generic_xlsx",
  label: "XLSX — универсальный (Date / Amount / Description; Альфа-Банк BY: Дебет / Кредит / Назначение)",
  accepts: ["xlsx"],
  async parse({ bytes }) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) {
      return { transactions: [], period_from: null, period_to: null, closing_balance: null, warnings: ["В файле нет листов"] };
    }
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const out: string[] = [];
      const values = row.values as ExcelJS.CellValue[];
      for (let i = 1; i < values.length; i++) out.push(cellText(values[i]));
      rows.push(out);
    });
    return mapTable(rows);
  },
};
