import { syncFxMissing, syncFxRecent } from "@/lib/expenses/fx-sync";
import { earliestTransactionMonth } from "@/lib/data/expenses";
import { addMonths, currentMonthKey } from "@/lib/expenses/months";

/**
 * Monthly-average FX refresh from NBP, hit daily by GitHub Actions (same
 * CRON_SECRET contract as invoice-reminders). Default: current + previous
 * month, so a closed month settles once NBP publishes its last quote.
 * `?backfill=1` fills every month since the earliest transaction.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ ok: false, error: "CRON_SECRET is not set" }, { status: 500 });
  const url = new URL(request.url);
  const auth = request.headers.get("authorization") ?? "";
  const provided = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : (url.searchParams.get("secret") ?? "");
  if (provided !== secret) return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  try {
    const results =
      url.searchParams.get("backfill") === "1"
        ? await syncFxMissing((await earliestTransactionMonth()) ?? addMonths(currentMonthKey(), -12))
        : await syncFxRecent(2);
    return Response.json({ ok: true, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "sync failed";
    return Response.json({ ok: false, error: message }, { status: 502 });
  }
}
