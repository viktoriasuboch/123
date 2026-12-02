import { z } from "zod";
import type { MonthKey } from "./months";

/**
 * Monthly average USD rates from Narodowy Bank Polski. Table A quotes USD
 * and EUR daily, table B quotes AED and BYN weekly (Wednesdays); every
 * quote is PLN per unit, so USD-per-unit = quote(X) / quote(USD) on the
 * same date, and the month value is the mean over the available dates.
 */
const NBP = "https://api.nbp.pl/api/exchangerates/rates";

const RatesResponse = z.object({
  code: z.string(),
  rates: z.array(z.object({ effectiveDate: z.string(), mid: z.number() })),
});

export type FxPoint = { date: string; usdPerUnit: number };
export type MonthlyFx = { currency: string; month: MonthKey; rate: number; sampleCount: number };

const TABLE: Record<string, "a" | "b"> = { USD: "a", EUR: "a", AED: "b", BYN: "b" };
export const NBP_CURRENCIES = ["EUR", "PLN", "AED", "BYN"] as const;

/** The month's dates, capped at today: NBP rejects a range that ends in the future. */
function monthRange(month: MonthKey, today = new Date().toISOString().slice(0, 10)): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(last).padStart(2, "0")}`;
  return { from: `${month}-01`, to: end < today ? end : today };
}

async function fetchSeries(code: string, month: MonthKey): Promise<Map<string, number>> {
  const table = TABLE[code];
  if (!table) throw new Error(`NBP: no table for ${code}`);
  const { from, to } = monthRange(month);
  if (to < from) return new Map();
  const res = await fetch(`${NBP}/${table}/${code.toLowerCase()}/${from}/${to}/?format=json`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404 || res.status === 400) return new Map();
  if (!res.ok) throw new Error(`NBP ${code} ${month}: http ${res.status}`);
  const parsed = RatesResponse.parse(await res.json());
  return new Map(parsed.rates.map((r) => [r.effectiveDate, r.mid]));
}

/** PLN per USD on `date`, or the latest quote before it. */
function usdOn(usdSeries: Map<string, number>, date: string): number | null {
  const direct = usdSeries.get(date);
  if (direct) return direct;
  const earlier = [...usdSeries.keys()].filter((d) => d < date).sort();
  const prev = earlier[earlier.length - 1];
  return prev ? (usdSeries.get(prev) ?? null) : null;
}

export function averageUsdPerUnit(
  currency: string,
  series: Map<string, number>,
  usdSeries: Map<string, number>,
): { rate: number; sampleCount: number } | null {
  const points: number[] = [];
  if (currency === "PLN") {
    for (const plnPerUsd of usdSeries.values()) points.push(1 / plnPerUsd);
  } else {
    for (const [date, plnPerUnit] of series) {
      const plnPerUsd = usdOn(usdSeries, date);
      if (plnPerUsd) points.push(plnPerUnit / plnPerUsd);
    }
  }
  if (points.length === 0) return null;
  const rate = points.reduce((s, x) => s + x, 0) / points.length;
  return { rate: Math.round(rate * 1e8) / 1e8, sampleCount: points.length };
}

/** All four currencies for one month; currencies without quotes are omitted. */
export async function fetchNbpMonth(month: MonthKey): Promise<MonthlyFx[]> {
  const usd = await fetchSeries("USD", month);
  if (usd.size === 0) return [];
  const out: MonthlyFx[] = [];
  for (const currency of NBP_CURRENCIES) {
    const series = currency === "PLN" ? usd : await fetchSeries(currency, month);
    const avg = averageUsdPerUnit(currency, series, usd);
    if (avg) out.push({ currency, month, rate: avg.rate, sampleCount: avg.sampleCount });
  }
  return out;
}
