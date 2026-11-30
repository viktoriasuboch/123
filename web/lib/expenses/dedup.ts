import { createHash } from "node:crypto";

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Stable identity of a statement row: account + date + amount + direction
 * + normalised description + operation number. Two identical rows in one
 * file are legitimate (two coffees), so the caller passes `occurrence`
 * (0, 1, 2…) to keep them apart while a re-upload still collides.
 */
export function dedupHash(
  accountId: string,
  tx: { tx_date: string; amount: number; direction: string; description: string; operation_ref: string | null },
  occurrence = 0,
): string {
  const key = [
    accountId,
    tx.tx_date,
    tx.amount.toFixed(2),
    tx.direction,
    normalize(tx.description),
    tx.operation_ref ? normalize(tx.operation_ref) : "",
    occurrence > 0 ? `#${occurrence}` : "",
  ].join("|");
  return sha256Hex(key);
}
