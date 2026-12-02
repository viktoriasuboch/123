import type { StatementParser } from "./types";
import { genericCsv } from "./generic-csv";
import { genericXlsx } from "./generic-xlsx";
import { genericXls } from "./generic-xls";
import { genericPdf } from "./generic-pdf";
import { upworkCsv } from "./upwork-csv";
import { paypalCsv } from "./paypal-csv";

export type { ParsedStatement, ParsedTransaction, StatementParser } from "./types";

const REGISTRY: readonly StatementParser[] = [genericCsv, genericXlsx, genericXls, genericPdf, upworkCsv, paypalCsv];

export type ParserOption = { id: string; label: string; accepts: readonly string[] };

export function listParsers(): ParserOption[] {
  return REGISTRY.map(({ id, label, accepts }) => ({ id, label, accepts }));
}

export function getParser(id: string): StatementParser | null {
  return REGISTRY.find((p) => p.id === id) ?? null;
}

export function fileExtension(fileName: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

/** Account has no parser pinned → pick the generic one by extension. */
export function parserForFile(fileName: string): StatementParser | null {
  const ext = fileExtension(fileName);
  return REGISTRY.find((p) => p.accepts.includes(ext)) ?? null;
}
