import type { StatementParser } from "./types";
import { parseCsv } from "./csv";
import { mapTable } from "./table";
import { isUpworkTable, mapUpwork } from "./upwork-csv";
import { isPaypalTable, mapPaypal } from "./paypal-csv";

export const genericCsv: StatementParser = {
  id: "generic_csv",
  label: "CSV — универсальный (заголовки Date / Amount / Description; Upwork «Transactions» и PayPal «Activity» распознаются сами)",
  accepts: ["csv", "txt"],
  async parse({ bytes }) {
    const text = new TextDecoder("utf-8").decode(bytes);
    const rows = parseCsv(text);
    if (isUpworkTable(rows)) return mapUpwork(rows);
    if (isPaypalTable(rows)) return mapPaypal(rows);
    return mapTable(rows);
  },
};
