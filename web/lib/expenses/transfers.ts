import type { ExpTransaction } from "@/lib/schemas";

const DAY = 86_400_000;

export type TransferPair = { expense: ExpTransaction; income: ExpTransaction };

/**
 * Candidate internal transfers: an expense on one own account and an
 * income on another own account, same currency and amount, dated within
 * `windowDays` of each other, neither already paired. Greedy, closest
 * date first, each transaction used once.
 */
export function findTransferPairs(txs: ExpTransaction[], windowDays = 3): TransferPair[] {
  const free = txs.filter((t) => !t.transfer_pair_id);
  const incomes = free.filter((t) => t.direction === "income");
  const expenses = free.filter((t) => t.direction === "expense");
  const used = new Set<string>();
  const pairs: TransferPair[] = [];
  const byKey = new Map<string, ExpTransaction[]>();
  for (const inc of incomes) {
    const key = `${inc.currency}|${inc.amount.toFixed(2)}`;
    (byKey.get(key) ?? byKey.set(key, []).get(key)!).push(inc);
  }
  for (const exp of expenses) {
    const candidates = (byKey.get(`${exp.currency}|${exp.amount.toFixed(2)}`) ?? [])
      .filter((inc) => !used.has(inc.id) && inc.account_id !== exp.account_id)
      .map((inc) => ({ inc, gap: Math.abs(Date.parse(inc.tx_date) - Date.parse(exp.tx_date)) / DAY }))
      .filter((c) => c.gap <= windowDays)
      .sort((a, b) => a.gap - b.gap);
    const best = candidates[0];
    if (!best) continue;
    used.add(best.inc.id);
    used.add(exp.id);
    pairs.push({ expense: exp, income: best.inc });
  }
  return pairs;
}
