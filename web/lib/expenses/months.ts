import { MONTHS } from "@/lib/months";

/** "YYYY-MM" keys; the dashboard grain. */
export type MonthKey = string;

export function monthKeyOf(isoDate: string): MonthKey {
  return isoDate.slice(0, 7);
}

export function addMonths(key: MonthKey, n: number): MonthKey {
  const [y, m] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

export function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = [];
  let cur = from;
  while (cur <= to && out.length < 120) {
    out.push(cur);
    cur = addMonths(cur, 1);
  }
  return out;
}

export function currentMonthKey(now = new Date()): MonthKey {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "Окт '26" */
export function shortMonthLabel(key: MonthKey): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1].slice(0, 3)} '${String(y).slice(2)}`;
}

export function isMonthKey(s: string | undefined): s is MonthKey {
  return !!s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}
