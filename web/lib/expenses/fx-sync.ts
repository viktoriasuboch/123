import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";
import { fetchNbpMonth, NBP_CURRENCIES } from "./fx-nbp";
import { addMonths, currentMonthKey, monthsBetween, type MonthKey } from "./months";
import { listFxRates } from "@/lib/data/expenses";

export type FxSyncResult = { month: MonthKey; written: number; manualKept: number; missing: string[] };

/**
 * Pull NBP averages for one month. A manual override keeps its
 * `rate_to_usd`; the fresh value lands in `auto_rate` so the page can show
 * both. Months with no quotes yet (future, or NBP not published) write
 * nothing.
 */
export async function syncFxMonth(month: MonthKey): Promise<FxSyncResult> {
  const sb = createServerSupabase();
  const fetched = await fetchNbpMonth(month);
  const got = new Set(fetched.map((f) => f.currency));
  const missing = NBP_CURRENCIES.filter((c) => !got.has(c));
  let written = 0;
  let manualKept = 0;
  const now = new Date().toISOString();
  for (const f of fetched) {
    const { data: existing, error: readErr } = await sb
      .from("fx_rates")
      .select("is_manual")
      .eq("currency", f.currency)
      .eq("month", `${month}-01`)
      .maybeSingle();
    if (readErr) throw readErr;
    const isManual = (existing as { is_manual?: boolean } | null)?.is_manual === true;
    const patch = isManual
      ? { auto_rate: f.rate, sample_count: f.sampleCount, fetched_at: now }
      : { rate_to_usd: f.rate, auto_rate: f.rate, sample_count: f.sampleCount, fetched_at: now, source: "nbp", is_manual: false };
    const { error } = await sb
      .from("fx_rates")
      .upsert({ currency: f.currency, month: `${month}-01`, ...patch }, { onConflict: "currency,month" });
    if (error) throw error;
    if (isManual) manualKept++;
    else written++;
  }
  return { month, written, manualKept, missing: [...missing] };
}

/** Current and previous month — the daily cron's default. */
export async function syncFxRecent(count = 2): Promise<FxSyncResult[]> {
  const now = currentMonthKey();
  const out: FxSyncResult[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(await syncFxMonth(addMonths(now, -i)));
  return out;
}

/** Every month from `fromMonth` to now that lacks at least one NBP currency. */
export async function syncFxMissing(fromMonth: MonthKey, cap = 36): Promise<FxSyncResult[]> {
  const to = currentMonthKey();
  const have = new Set((await listFxRates(fromMonth, to)).map((r) => `${r.currency}|${r.month.slice(0, 7)}`));
  const months = monthsBetween(fromMonth, to).filter((m) => NBP_CURRENCIES.some((c) => !have.has(`${c}|${m}`)));
  const out: FxSyncResult[] = [];
  for (const m of months.slice(-cap)) out.push(await syncFxMonth(m));
  return out;
}
