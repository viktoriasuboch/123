import type { StatementParser } from "./types";
import { parseCsv } from "./csv";
import { mapTable } from "./table";
import { isUpworkTable, mapUpwork } from "./upwork-csv";

export const genericCsv: StatementParser = {
  id: "generic_csv",
  label: "CSV — универсальный (заголовки Date / Amount / Description; Upwork «Transactions» распознаётся сам)",
  accepts: ["csv", "txt"],
  async parse({ bytes }) {
    const text = new TextDecoder("utf-8").decode(bytes);
    const rows = parseCsv(text);
    return isUpworkTable(rows) ? mapUpwork(rows) : mapTable(rows);
  },
};
