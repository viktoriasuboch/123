import type { StatementParser } from "./types";
import { parseCsv } from "./csv";
import { mapTable } from "./table";

export const genericCsv: StatementParser = {
  id: "generic_csv",
  label: "CSV — универсальный (заголовки Date / Amount / Description)",
  accepts: ["csv", "txt"],
  async parse({ bytes }) {
    const text = new TextDecoder("utf-8").decode(bytes);
    return mapTable(parseCsv(text));
  },
};
