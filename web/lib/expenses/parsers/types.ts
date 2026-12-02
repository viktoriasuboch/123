export type ParsedTransaction = {
  tx_date: string;
  amount: number;
  direction: "expense" | "income";
  description: string;
  counterparty: string | null;
  operation_ref: string | null;
  balance_after: number | null;
};

export type ParsedStatement = {
  transactions: ParsedTransaction[];
  period_from: string | null;
  period_to: string | null;
  closing_balance: number | null;
  warnings: string[];
  /** ISO codes the statement declares (summary «Account Currency» or a per-row currency column). */
  currencies?: string[];
};

export type ParserInput = {
  bytes: Uint8Array;
  fileName: string;
};

export type StatementParser = {
  id: string;
  label: string;
  accepts: readonly string[];
  parse: (input: ParserInput) => Promise<ParsedStatement>;
};
