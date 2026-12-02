import "server-only";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  ExpAccount,
  ExpBalance,
  ExpCategory,
  ExpImport,
  ExpRule,
  ExpTransaction,
  ExpForecastOverride,
  ExpStaff,
  FxRate,
} from "@/lib/schemas";
import { sortRules } from "@/lib/expenses/rules";
import { addMonths } from "@/lib/expenses/months";

const sb = () => createServerSupabase();

const IMPORT_COLUMNS =
  "id,account_id,file_name,file_hash,storage_path,status,period_from,period_to,row_count,inserted_count,duplicate_count,uncategorized_count,closing_balance,closing_balance_source,imported_by,created_at,committed_at";

export async function listExpAccounts(): Promise<ExpAccount[]> {
  const { data, error } = await sb()
    .from("exp_accounts")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return z.array(ExpAccount).parse(data ?? []);
}

export async function getExpAccount(id: string): Promise<ExpAccount | null> {
  const { data, error } = await sb()
    .from("exp_accounts")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? ExpAccount.parse(data) : null;
}

export async function countExpTransactions(): Promise<number> {
  const { count, error } = await sb()
    .from("exp_transactions")
    .select("id", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

export async function listExpImports(accountId?: string): Promise<ExpImport[]> {
  let q = sb().from("exp_imports").select(IMPORT_COLUMNS).order("created_at", { ascending: false });
  if (accountId) q = q.eq("account_id", accountId);
  const { data, error } = await q;
  if (error) throw error;
  return z.array(ExpImport).parse(data ?? []);
}

/** Includes the staged rows — only for the preview page and commit. */
export async function getExpImport(id: string): Promise<ExpImport | null> {
  const { data, error } = await sb()
    .from("exp_imports")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? ExpImport.parse(data) : null;
}

export async function listAccountTransactions(
  accountId: string,
  limit = 50,
): Promise<ExpTransaction[]> {
  const { data, error } = await sb()
    .from("exp_transactions")
    .select("*")
    .eq("account_id", accountId)
    .order("tx_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return z.array(ExpTransaction).parse(data ?? []);
}

export async function countAccountTransactions(accountId: string): Promise<number> {
  const { count, error } = await sb()
    .from("exp_transactions")
    .select("id", { count: "exact", head: true })
    .eq("account_id", accountId);
  if (error) throw error;
  return count ?? 0;
}

export async function listExpRules(): Promise<ExpRule[]> {
  const { data, error } = await sb()
    .from("exp_rules")
    .select("*")
    .eq("is_active", true);
  if (error) throw error;
  return sortRules(z.array(ExpRule).parse(data ?? []));
}

export async function listExpCategories(): Promise<ExpCategory[]> {
  const { data, error } = await sb()
    .from("exp_categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return z.array(ExpCategory).parse(data ?? []);
}

export async function listAccountBalances(accountId: string): Promise<ExpBalance[]> {
  const { data, error } = await sb()
    .from("exp_balances")
    .select("*")
    .eq("account_id", accountId)
    .order("month", { ascending: false });
  if (error) throw error;
  return z.array(ExpBalance).parse(data ?? []);
}

/** Latest committed import per account, for the accounts list. */
export async function lastImportByAccount(): Promise<Map<string, ExpImport>> {
  const imports = await listExpImports();
  const out = new Map<string, ExpImport>();
  for (const imp of imports) {
    if (imp.status !== "committed") continue;
    if (!out.has(imp.account_id)) out.set(imp.account_id, imp);
  }
  return out;
}

export type TxFilters = {
  from?: string;
  to?: string;
  entity?: string;
  account?: string;
  category?: string;
  uncategorized?: boolean;
  internal?: "exclude" | "only";
  q?: string;
  limit?: number;
};

/** Category plus all its descendants (tree is two levels deep). */
export function categoryWithChildren(categories: ExpCategory[], id: string): string[] {
  return [id, ...categories.filter((c) => c.parent_id === id).map((c) => c.id)];
}

const sanitizeLike = (q: string) => q.replace(/[,()%\\]/g, " ").trim();

export async function listExpTransactions(f: TxFilters = {}): Promise<ExpTransaction[]> {
  let q = sb()
    .from("exp_transactions")
    .select("*")
    .order("tx_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(f.limit ?? 500);
  if (f.from) q = q.gte("tx_date", f.from);
  if (f.to) q = q.lte("tx_date", f.to);
  if (f.account) q = q.eq("account_id", f.account);
  else if (f.entity) {
    const accounts = await listExpAccounts();
    const ids = accounts.filter((a) => a.legal_entity === f.entity).map((a) => a.id);
    if (ids.length === 0) return [];
    q = q.in("account_id", ids);
  }
  if (f.category) {
    const categories = await listExpCategories();
    q = q.in("category_id", categoryWithChildren(categories, f.category));
  }
  if (f.uncategorized) q = q.is("category_id", null).eq("is_internal_transfer", false);
  if (f.internal === "exclude") q = q.eq("is_internal_transfer", false);
  if (f.internal === "only") q = q.eq("is_internal_transfer", true);
  if (f.q) {
    const s = sanitizeLike(f.q);
    if (s) q = q.or(`description.ilike.%${s}%,counterparty.ilike.%${s}%,comment.ilike.%${s}%`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return z.array(ExpTransaction).parse(data ?? []);
}

export async function countUncategorized(): Promise<number> {
  const { count, error } = await sb()
    .from("exp_transactions")
    .select("id", { count: "exact", head: true })
    .is("category_id", null)
    .eq("is_internal_transfer", false)
    .eq("direction", "expense");
  if (error) throw error;
  return count ?? 0;
}

export async function listAllExpRules(): Promise<ExpRule[]> {
  const { data, error } = await sb().from("exp_rules").select("*");
  if (error) throw error;
  return sortRules(z.array(ExpRule).parse(data ?? []));
}

export async function getExpRule(id: string): Promise<ExpRule | null> {
  const { data, error } = await sb().from("exp_rules").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? ExpRule.parse(data) : null;
}

export async function listAllExpTransactionsLight(): Promise<ExpTransaction[]> {
  const { data, error } = await sb()
    .from("exp_transactions")
    .select("*")
    .order("tx_date", { ascending: false });
  if (error) throw error;
  return z.array(ExpTransaction).parse(data ?? []);
}

export async function listFxRates(fromMonth?: string, toMonth?: string): Promise<FxRate[]> {
  let q = sb().from("fx_rates").select("*").order("month", { ascending: true });
  if (fromMonth) q = q.gte("month", `${fromMonth}-01`);
  if (toMonth) q = q.lte("month", `${toMonth}-01`);
  const { data, error } = await q;
  if (error) throw error;
  return z.array(FxRate).parse(data ?? []);
}

/**
 * Transactions that can land in [from, to] months: paid inside the window,
 * or paid earlier but amortised (their spread may reach into it).
 */
export async function listTransactionsForPeriod(
  fromMonth: string,
  toMonth: string,
  accountIds: string[] | null,
): Promise<ExpTransaction[]> {
  if (accountIds && accountIds.length === 0) return [];
  const fromDate = `${fromMonth}-01`;
  const beforeDate = `${addMonths(toMonth, 1)}-01`;
  let q = sb()
    .from("exp_transactions")
    .select("*")
    .lt("tx_date", beforeDate)
    .or(`tx_date.gte.${fromDate},amortize_months.not.is.null`)
    .order("tx_date", { ascending: false })
    .limit(20000);
  if (accountIds) q = q.in("account_id", accountIds);
  const { data, error } = await q;
  if (error) throw error;
  return z.array(ExpTransaction).parse(data ?? []);
}

export async function earliestTransactionMonth(): Promise<string | null> {
  const { data, error } = await sb()
    .from("exp_transactions")
    .select("tx_date")
    .order("tx_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const d = (data as { tx_date?: string } | null)?.tx_date;
  return d ? d.slice(0, 7) : null;
}

export async function listAllBalances(fromMonth?: string): Promise<ExpBalance[]> {
  let q = sb().from("exp_balances").select("*").order("month", { ascending: true });
  if (fromMonth) q = q.gte("month", `${fromMonth}-01`);
  const { data, error } = await q;
  if (error) throw error;
  return z.array(ExpBalance).parse(data ?? []);
}

export async function listExpStaff(): Promise<ExpStaff[]> {
  const { data, error } = await sb()
    .from("exp_staff")
    .select("*")
    .order("person_name", { ascending: true });
  if (error) throw error;
  return z.array(ExpStaff).parse(data ?? []);
}

export async function listForecastOverrides(fromMonth: string, toMonth: string): Promise<ExpForecastOverride[]> {
  const { data, error } = await sb()
    .from("exp_forecast_overrides")
    .select("*")
    .gte("month", `${fromMonth}-01`)
    .lte("month", `${toMonth}-01`);
  if (error) throw error;
  return z.array(ExpForecastOverride).parse(data ?? []);
}

export type DevCandidate = { dev_name: string; employment_type: "staff" | "freelancer"; salary: number; projects: number };

/** Active developers from the Projects registry not yet in exp_staff — for the import dialog. */
export async function listDevRegistryCandidates(): Promise<DevCandidate[]> {
  const [{ data, error }, staff] = await Promise.all([
    sb().from("project_members").select("dev_name, employment_type, salary, is_active"),
    listExpStaff(),
  ]);
  if (error) throw error;
  const taken = new Set(staff.map((s) => (s.dev_name ?? s.person_name).toLowerCase()));
  const by = new Map<string, DevCandidate>();
  for (const row of (data ?? []) as Array<{ dev_name: string; employment_type: string | null; salary: number | null; is_active: boolean | null }>) {
    if (row.is_active === false) continue;
    const name = row.dev_name?.trim();
    if (!name || taken.has(name.toLowerCase())) continue;
    const cur = by.get(name) ?? { dev_name: name, employment_type: "freelancer", salary: 0, projects: 0 };
    cur.projects += 1;
    if (row.employment_type === "staff") cur.employment_type = "staff";
    cur.salary = Math.max(cur.salary, Number(row.salary) || 0);
    by.set(name, cur);
  }
  return [...by.values()].sort((a, b) => a.dev_name.localeCompare(b.dev_name));
}

/** Transactions of the given categories paid in [fromMonth, toMonth]. */
export async function listTransactionsInCategories(
  categoryIds: string[],
  fromMonth: string,
  toMonth: string,
  accountId?: string,
): Promise<ExpTransaction[]> {
  if (categoryIds.length === 0) return [];
  let q = sb()
    .from("exp_transactions")
    .select("*")
    .in("category_id", categoryIds)
    .gte("tx_date", `${fromMonth}-01`)
    .lt("tx_date", `${addMonths(toMonth, 1)}-01`)
    .order("tx_date", { ascending: false })
    .limit(5000);
  if (accountId) q = q.eq("account_id", accountId);
  const { data, error } = await q;
  if (error) throw error;
  return z.array(ExpTransaction).parse(data ?? []);
}

/** Every transaction spread over months (amortised), newest start first. */
export async function listAmortizedTransactions(): Promise<ExpTransaction[]> {
  const { data, error } = await sb()
    .from("exp_transactions")
    .select("*")
    .not("amortize_months", "is", null)
    .order("amortize_from", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return z.array(ExpTransaction).parse(data ?? []);
}

