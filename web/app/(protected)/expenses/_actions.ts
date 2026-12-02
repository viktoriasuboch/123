"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  Currency,
  ExpAccount,
  ExpAccountInsert,
  ExpAccountUpdate,
  ExpBalance,
  ExpCategoryInsert,
  ExpCategoryUpdate,
  ExpForecastOverride,
  ExpRuleInsert,
  ExpRuleUpdate,
  ExpStaffInsert,
  ExpStaffUpdate,
  ExpTransactionInsert,
  FxRate,
  LegalEntity,
  PayrollMonthInput,
  StagedPayload,
  TxEditInput,
  Uuid,
  type ExpRule,
  type StagedTransaction,
} from "@/lib/schemas";
import {
  earliestTransactionMonth,
  getExpAccount,
  getExpImport,
  listAllExpTransactionsLight,
  listExpAccounts,
  listDevRegistryCandidates,
  listExpCategories,
  listExpRules,
  listExpTransactions,
} from "@/lib/data/expenses";
import { getParser, parserForFile } from "@/lib/expenses/parsers";
import { dedupHash, sha256Hex } from "@/lib/expenses/dedup";
import { applyRules, ruleMatches, sortRules } from "@/lib/expenses/rules";
import { findTransferPairs } from "@/lib/expenses/transfers";
import { syncFxMissing, syncFxMonth, type FxSyncResult } from "@/lib/expenses/fx-sync";
import { addMonths, currentMonthKey, isMonthKey } from "@/lib/expenses/months";
import { monthStart } from "@/lib/expenses/format";
import { payrollAccountName, payrollAccounts, payrollColumns, payrollDedupHash } from "@/lib/expenses/payroll";
import { fmtDate } from "@/lib/calc";

const sb = () => createServerSupabase();

const optStr = (v: FormDataEntryValue | null) => {
  const s = (v as string | null)?.trim();
  return s ? s : null;
};

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const BUCKET = "statements";

function revalidateExpenses() {
  revalidatePath("/expenses", "layout");
}

/* ─── accounts ──────────────────────────────────────────────────────── */

function accountFields(formData: FormData) {
  return {
    name: formData.get("name"),
    bank: optStr(formData.get("bank")),
    kind: formData.get("kind") || "bank",
    holder: optStr(formData.get("holder")),
    legal_entity: optStr(formData.get("legal_entity")),
    currency: formData.get("currency"),
    parser_kind: optStr(formData.get("parser_kind")),
    is_active: formData.get("is_active") !== "false",
    notes: optStr(formData.get("notes")),
  };
}

export async function createExpAccount(formData: FormData) {
  await requireAdmin();
  const parsed = ExpAccountInsert.safeParse(accountFields(formData));
  if (!parsed.success) throw new Error("Проверь поля счёта");
  const { error } = await sb().from("exp_accounts").insert(parsed.data);
  if (error) throw error;
  revalidateExpenses();
}

export async function updateExpAccount(id: string, formData: FormData) {
  await requireAdmin();
  Uuid.parse(id);
  const parsed = ExpAccountUpdate.safeParse(accountFields(formData));
  if (!parsed.success) throw new Error("Проверь поля счёта");
  const { error } = await sb().from("exp_accounts").update(parsed.data).eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

/* ─── statement import ──────────────────────────────────────────────── */

const safeFileName = (name: string) =>
  name.replace(/[^\w.\-]+/g, "_").slice(-120) || "statement";

export async function uploadStatement(formData: FormData) {
  const user = await requireAdmin();
  const accountId = Uuid.parse(formData.get("account_id"));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Файл не выбран");
  if (file.size > MAX_FILE_BYTES) throw new Error("Файл больше 20 МБ");

  const account = await getExpAccount(accountId);
  if (!account) throw new Error("Счёт не найден");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileHash = sha256Hex(bytes);
  const { data: same, error: sameErr } = await sb()
    .from("exp_imports")
    .select("created_at")
    .eq("account_id", accountId)
    .eq("file_hash", fileHash)
    .eq("status", "committed")
    .maybeSingle();
  if (sameErr) throw sameErr;
  if (same) {
    throw new Error(
      `Этот файл уже импортирован ${fmtDate((same as { created_at: string }).created_at)}`,
    );
  }

  const parser =
    (account.parser_kind ? getParser(account.parser_kind) : null) ??
    parserForFile(file.name);
  if (!parser) throw new Error("Для этого формата нет парсера");
  const parsed = await parser.parse({ bytes, fileName: file.name });
  const foreign = (parsed.currencies ?? []).filter((c) => c !== account.currency && !(c === "USDT" && account.currency === "USD"));
  if (foreign.length) {
    throw new Error(
      `В выписке валюта ${(parsed.currencies ?? []).join(", ")}, а счёт «${account.name}» в ${account.currency}. Загрузи её на счёт в ${foreign[0]} (если такого нет — создай в настройках ⚙ → Счета).`,
    );
  }

  const seen = new Map<string, number>();
  const hashed = parsed.transactions.map((tx) => {
    const base = dedupHash(accountId, tx);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return { ...tx, dedup_hash: n === 0 ? base : dedupHash(accountId, tx, n) };
  });

  const existing = new Set<string>();
  const hashes = hashed.map((h) => h.dedup_hash);
  for (let i = 0; i < hashes.length; i += 300) {
    const { data, error } = await sb()
      .from("exp_transactions")
      .select("dedup_hash")
      .eq("account_id", accountId)
      .in("dedup_hash", hashes.slice(i, i + 300));
    if (error) throw error;
    for (const row of (data ?? []) as Array<{ dedup_hash: string }>) existing.add(row.dedup_hash);
  }

  const rules = await listExpRules();
  const rows: StagedTransaction[] = hashed.map((tx) => {
    const hit = applyRules(rules, {
      account_id: accountId,
      direction: tx.direction,
      amount: tx.amount,
      description: tx.description,
      counterparty: tx.counterparty,
    });
    return {
      tx_date: tx.tx_date,
      amount: tx.amount,
      direction: tx.direction,
      description: tx.description,
      counterparty: tx.counterparty,
      operation_ref: tx.operation_ref,
      balance_after: tx.balance_after,
      dedup_hash: tx.dedup_hash,
      duplicate: existing.has(tx.dedup_hash),
      category_id: hit?.category_id ?? null,
      rule_id: hit?.rule_id ?? null,
      is_internal_transfer: hit?.is_internal_transfer ?? false,
    };
  });
  const fresh = rows.filter((r) => !r.duplicate);

  const importId = randomUUID();
  const storagePath = `${accountId}/${importId}/${safeFileName(file.name)}`;
  const up = await sb()
    .storage.from(BUCKET)
    .upload(storagePath, bytes, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
  if (up.error) throw new Error(`Storage: ${up.error.message}`);

  const payload: StagedPayload = { rows, warnings: parsed.warnings };
  const { error } = await sb().from("exp_imports").insert({
    id: importId,
    account_id: accountId,
    file_name: file.name,
    file_hash: fileHash,
    storage_path: storagePath,
    status: "preview",
    period_from: parsed.period_from,
    period_to: parsed.period_to,
    staged: payload,
    row_count: rows.length,
    inserted_count: 0,
    duplicate_count: rows.length - fresh.length,
    uncategorized_count: fresh.filter((r) => !r.category_id && !r.is_internal_transfer).length,
    closing_balance: parsed.closing_balance,
    closing_balance_source: parsed.closing_balance === null ? null : "statement",
    imported_by: user.email,
  });
  if (error) throw error;
  revalidateExpenses();
  redirect(`/expenses/imports/${importId}`);
}

export async function setImportClosingBalance(id: string, formData: FormData) {
  await requireAdmin();
  Uuid.parse(id);
  const parsed = ExpBalance.shape.balance.safeParse(formData.get("closing_balance"));
  if (!parsed.success) throw new Error("Введи число");
  const { error } = await sb()
    .from("exp_imports")
    .update({ closing_balance: parsed.data, closing_balance_source: "manual" })
    .eq("id", id)
    .eq("status", "preview");
  if (error) throw error;
  revalidateExpenses();
}

export async function commitImport(id: string) {
  const user = await requireAdmin();
  Uuid.parse(id);
  const imp = await getExpImport(id);
  if (!imp) throw new Error("Импорт не найден");
  if (imp.status !== "preview") throw new Error("Импорт уже подтверждён");
  const account = await getExpAccount(imp.account_id);
  if (!account) throw new Error("Счёт не найден");
  const payload = StagedPayload.parse(imp.staged);
  const fresh = payload.rows.filter((r) => !r.duplicate);

  const inserts = fresh.map((r) =>
    ExpTransactionInsert.parse({
      account_id: imp.account_id,
      import_id: imp.id,
      source: "import",
      tx_date: r.tx_date,
      amount: r.amount,
      direction: r.direction,
      currency: account.currency,
      description: r.description,
      counterparty: r.counterparty,
      operation_ref: r.operation_ref,
      category_id: r.category_id,
      rule_id: r.rule_id,
      is_internal_transfer: r.is_internal_transfer,
      dedup_hash: r.dedup_hash,
      created_by: user.email,
    }),
  );

  let inserted = 0;
  for (let i = 0; i < inserts.length; i += 500) {
    const { data, error } = await sb()
      .from("exp_transactions")
      .upsert(inserts.slice(i, i + 500), {
        onConflict: "account_id,dedup_hash",
        ignoreDuplicates: true,
      })
      .select("id");
    if (error) throw error;
    inserted += data?.length ?? 0;
  }

  if (imp.closing_balance != null && imp.period_to) {
    const { error } = await sb().from("exp_balances").upsert(
      {
        account_id: imp.account_id,
        month: monthStart(imp.period_to),
        balance: imp.closing_balance,
        source: imp.closing_balance_source ?? "statement",
        import_id: imp.id,
        updated_by: user.email,
      },
      { onConflict: "account_id,month" },
    );
    if (error) throw error;
  }

  const { error } = await sb()
    .from("exp_imports")
    .update({
      status: "committed",
      inserted_count: inserted,
      committed_at: new Date().toISOString(),
      staged: { rows: [], warnings: payload.warnings },
    })
    .eq("id", id);
  if (error) throw error;
  revalidateExpenses();
  redirect(`/expenses/accounts/${imp.account_id}`);
}

export async function cancelImport(id: string) {
  await requireAdmin();
  Uuid.parse(id);
  const imp = await getExpImport(id);
  if (!imp) throw new Error("Импорт не найден");
  if (imp.status !== "preview") throw new Error("Подтверждённый импорт не отменяется");
  if (imp.storage_path) {
    await sb().storage.from(BUCKET).remove([imp.storage_path]);
  }
  const { error } = await sb().from("exp_imports").delete().eq("id", id);
  if (error) throw error;
  revalidateExpenses();
  redirect(`/expenses/accounts/${imp.account_id}`);
}

/* ─── manual transactions ───────────────────────────────────────────── */

export async function createManualTransaction(formData: FormData) {
  const user = await requireAdmin();
  const accountId = Uuid.parse(formData.get("account_id"));
  const account = await getExpAccount(accountId);
  if (!account) throw new Error("Счёт не найден");
  const internal = formData.get("is_internal_transfer") === "true";
  const categoryId = internal ? null : optStr(formData.get("category_id"));
  if (categoryId) {
    const categories = await listExpCategories();
    if (!categories.some((c) => c.id === categoryId)) throw new Error("Категория не найдена — обнови страницу");
  }
  const direction = formData.get("direction") || "expense";
  const amortRaw = optStr(formData.get("amortize_months"));
  const amortize_months = amortRaw && direction === "expense" && !internal ? Number(amortRaw) : null;
  if (amortize_months !== null && !(Number.isInteger(amortize_months) && amortize_months >= 1 && amortize_months <= 120)) {
    throw new Error("Разнести можно на 1–120 месяцев");
  }
  const amortFrom = optStr(formData.get("amortize_from"));
  const txDate = String(formData.get("tx_date") ?? "");
  const amortize_from = amortize_months ? `${isMonthKey(amortFrom ?? undefined) ? amortFrom : txDate.slice(0, 7)}-01` : null;
  const parsed = ExpTransactionInsert.safeParse({
    account_id: accountId,
    import_id: null,
    source: "manual",
    category_id: categoryId,
    amortize_months,
    amortize_from,
    tx_date: txDate,
    amount: formData.get("amount"),
    direction,
    currency: account.currency,
    description: (formData.get("description") as string | null)?.trim() ?? "",
    counterparty: optStr(formData.get("counterparty")),
    operation_ref: null,
    comment: optStr(formData.get("comment")),
    is_internal_transfer: internal,
    dedup_hash: `manual:${randomUUID()}`,
    created_by: user.email,
  });
  if (!parsed.success) throw new Error("Проверь дату, сумму и описание");
  if (parsed.data.amount <= 0) throw new Error("Сумма должна быть больше нуля");
  const { error } = await sb().from("exp_transactions").insert(parsed.data);
  if (error) throw error;
  revalidateExpenses();
}

/* ─── categories ────────────────────────────────────────────────────── */

function categoryFields(formData: FormData) {
  return {
    name: (formData.get("name") as string | null)?.trim(),
    parent_id: optStr(formData.get("parent_id")),
    sort_order: Number(formData.get("sort_order") ?? 0) || 0,
    is_active: formData.get("is_active") !== "false",
    is_payroll: formData.get("is_payroll") === "true",
    default_amortize_months: optStr(formData.get("default_amortize_months")),
    excluded_from_expenses: formData.get("excluded_from_expenses") === "true",
    statement_share: parseShare(optStr(formData.get("statement_share"))),
  };
}

function parseShare(raw: string | null): number | string | null {
  if (!raw) return null;
  const frac = raw.replace(/\s/g, "").match(/^(\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)$/);
  const n = frac
    ? Number(frac[1].replace(",", ".")) / Number(frac[2].replace(",", "."))
    : Number(raw.replace(",", "."));
  if (!Number.isFinite(n)) return raw;
  return n === 1 ? null : Math.round(n * 1e6) / 1e6;
}

export async function createExpCategory(formData: FormData) {
  await requireAdmin();
  const parsed = ExpCategoryInsert.safeParse(categoryFields(formData));
  if (!parsed.success) throw new Error("Проверь название категории");
  if (parsed.data.parent_id) {
    const categories = await listExpCategories();
    const parent = categories.find((c) => c.id === parsed.data.parent_id);
    if (!parent) throw new Error("Родительская категория не найдена");
    if (parent.parent_id) throw new Error("Дерево только в два уровня: категория → подкатегория");
  }
  const { error } = await sb().from("exp_categories").insert(parsed.data);
  if (error) throw error.code === "23505" ? new Error("Такая категория уже есть") : error;
  revalidateExpenses();
}

export async function updateExpCategory(id: string, formData: FormData) {
  await requireAdmin();
  Uuid.parse(id);
  const parsed = ExpCategoryUpdate.safeParse(categoryFields(formData));
  if (!parsed.success) throw new Error("Проверь поля категории (доля — число от 0 до 1 или дробь вида 34/35)");
  const categories = await listExpCategories();
  const me = categories.find((c) => c.id === id);
  if (!me) throw new Error("Категория не найдена");
  if (parsed.data.parent_id) {
    if (parsed.data.parent_id === id) throw new Error("Категория не может быть своим родителем");
    const parent = categories.find((c) => c.id === parsed.data.parent_id);
    if (!parent || parent.parent_id) throw new Error("Родителем может быть только категория верхнего уровня");
    if (categories.some((c) => c.parent_id === id)) throw new Error("У категории есть подкатегории — сначала перенеси их");
  }
  const { error } = await sb().from("exp_categories").update(parsed.data).eq("id", id);
  if (error) throw error.code === "23505" ? new Error("Такая категория уже есть") : error;
  revalidateExpenses();
}

export async function deleteExpCategory(id: string) {
  await requireAdmin();
  Uuid.parse(id);
  const { error } = await sb().from("exp_categories").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") throw new Error("Категория используется (транзакции, сплиты или подкатегории) — деактивируй её вместо удаления");
    throw error;
  }
  revalidateExpenses();
}

/* ─── rules ─────────────────────────────────────────────────────────── */

function ruleFields(formData: FormData) {
  const num = (k: string) => {
    const s = (formData.get(k) as string | null)?.trim();
    return s ? s : null;
  };
  return {
    name: (formData.get("name") as string | null)?.trim(),
    priority: formData.get("priority") || 100,
    is_active: formData.get("is_active") !== "false",
    account_id: optStr(formData.get("account_id")),
    direction: optStr(formData.get("direction")),
    description_contains: optStr(formData.get("description_contains")),
    counterparty_contains: optStr(formData.get("counterparty_contains")),
    amount_min: num("amount_min"),
    amount_max: num("amount_max"),
    category_id: optStr(formData.get("category_id")),
    mark_internal: formData.get("mark_internal") === "true",
  };
}

function assertRuleShape(r: { category_id?: string | null; mark_internal?: boolean; description_contains?: string | null; counterparty_contains?: string | null; account_id?: string | null; amount_min?: number | null; amount_max?: number | null; direction?: string | null }) {
  if (!r.category_id && !r.mark_internal) throw new Error("Укажи категорию или пометку «внутренний перевод»");
  if (!r.description_contains && !r.counterparty_contains && !r.account_id && r.amount_min == null && r.amount_max == null && !r.direction) {
    throw new Error("Правило без условий поймает всё — добавь хотя бы одно условие");
  }
}

export async function createExpRule(formData: FormData) {
  await requireAdmin();
  const parsed = ExpRuleInsert.safeParse(ruleFields(formData));
  if (!parsed.success) throw new Error("Проверь поля правила");
  assertRuleShape(parsed.data);
  const { data, error } = await sb().from("exp_rules").insert(parsed.data).select("id").single();
  if (error) throw error;
  if (formData.get("apply_now") === "true") {
    await applyRulesToUncategorized();
  }
  revalidateExpenses();
  return (data as { id: string }).id;
}

export async function updateExpRule(id: string, formData: FormData) {
  await requireAdmin();
  Uuid.parse(id);
  const parsed = ExpRuleUpdate.safeParse(ruleFields(formData));
  if (!parsed.success) throw new Error("Проверь поля правила");
  assertRuleShape(parsed.data);
  const { error } = await sb().from("exp_rules").update(parsed.data).eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

export async function toggleExpRule(id: string, active: boolean) {
  await requireAdmin();
  Uuid.parse(id);
  const { error } = await sb().from("exp_rules").update({ is_active: active }).eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

export async function deleteExpRule(id: string) {
  await requireAdmin();
  Uuid.parse(id);
  const { error } = await sb().from("exp_rules").delete().eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

export type RuleTestResult = {
  total: number;
  uncategorized: number;
  sample: Array<{ id: string; tx_date: string; description: string; counterparty: string | null; amount: number; currency: string; direction: "expense" | "income" }>;
};

/** Dry run: which existing transactions this rule (as filled in the form) would catch. */
export async function testExpRule(formData: FormData): Promise<RuleTestResult> {
  await requireAdmin();
  const parsed = ExpRuleInsert.safeParse({ ...ruleFields(formData), category_id: null, mark_internal: true });
  if (!parsed.success) throw new Error("Проверь поля правила");
  const rule: ExpRule = { id: "00000000-0000-0000-0000-000000000000", ...parsed.data, is_active: true };
  const txs = await listAllExpTransactionsLight();
  const hits = txs.filter((t) =>
    ruleMatches(rule, {
      account_id: t.account_id,
      direction: t.direction,
      amount: t.amount,
      description: t.description,
      counterparty: t.counterparty ?? null,
    }),
  );
  return {
    total: hits.length,
    uncategorized: hits.filter((t) => !t.category_id && !t.is_internal_transfer).length,
    sample: hits.slice(0, 15).map((t) => ({
      id: t.id,
      tx_date: t.tx_date,
      description: t.description,
      counterparty: t.counterparty ?? null,
      amount: t.amount,
      currency: t.currency,
      direction: t.direction,
    })),
  };
}

async function applyRulesToUncategorized(): Promise<number> {
  const rules = sortRules(await listExpRules());
  if (rules.length === 0) return 0;
  const txs = await listExpTransactions({ uncategorized: true, limit: 10000 });
  const groups = new Map<string, { category_id: string | null; rule_id: string; is_internal_transfer: boolean; ids: string[] }>();
  for (const t of txs) {
    const hit = applyRules(rules, {
      account_id: t.account_id,
      direction: t.direction,
      amount: t.amount,
      description: t.description,
      counterparty: t.counterparty ?? null,
    });
    if (!hit) continue;
    const key = `${hit.rule_id}|${hit.category_id ?? ""}|${hit.is_internal_transfer}`;
    const g = groups.get(key) ?? { category_id: hit.category_id, rule_id: hit.rule_id, is_internal_transfer: hit.is_internal_transfer, ids: [] };
    g.ids.push(t.id);
    groups.set(key, g);
  }
  let updated = 0;
  for (const g of groups.values()) {
    for (let i = 0; i < g.ids.length; i += 300) {
      const chunk = g.ids.slice(i, i + 300);
      const { error } = await sb()
        .from("exp_transactions")
        .update({ category_id: g.category_id, rule_id: g.rule_id, is_internal_transfer: g.is_internal_transfer })
        .in("id", chunk);
      if (error) throw error;
      updated += chunk.length;
    }
  }
  return updated;
}

export async function reapplyRules(): Promise<number> {
  await requireAdmin();
  const n = await applyRulesToUncategorized();
  revalidateExpenses();
  return n;
}

/* ─── transaction edits ─────────────────────────────────────────────── */

export async function setTransactionCategory(id: string, categoryId: string | null) {
  await requireAdmin();
  Uuid.parse(id);
  const category_id = categoryId ? Uuid.parse(categoryId) : null;
  const { error } = await sb()
    .from("exp_transactions")
    .update({ category_id, rule_id: null })
    .eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

/**
 * Save the edit dialog: category, comment, internal flag. When the user
 * asks for it, also create a "description contains" rule with the same
 * result and run it over the uncategorised queue.
 */
export async function updateTransaction(id: string, raw: unknown): Promise<{ applied: number }> {
  await requireAdmin();
  Uuid.parse(id);
  const input = TxEditInput.parse(raw);
  const { data: before, error: readErr } = await sb()
    .from("exp_transactions")
    .select("is_internal_transfer, transfer_pair_id, source")
    .eq("id", id)
    .maybeSingle();
  if (readErr) throw readErr;
  if (!before) throw new Error("Транзакция не найдена");
  const was = before as { is_internal_transfer: boolean; transfer_pair_id: string | null; source: string };
  const manualEdit =
    was.source === "manual"
      ? { ...(input.tx_date ? { tx_date: input.tx_date } : {}), ...(input.amount ? { amount: Math.round(input.amount * 100) / 100 } : {}) }
      : {};
  const patch = input.is_internal_transfer
    ? { is_internal_transfer: true, category_id: null, rule_id: null, comment: input.comment.trim() || null }
    : {
        is_internal_transfer: false,
        transfer_pair_id: null,
        category_id: input.category_id,
        rule_id: null,
        comment: input.comment.trim() || null,
      };
  const { error } = await sb().from("exp_transactions").update({ ...patch, ...manualEdit }).eq("id", id);
  if (error) throw error;
  if (was.is_internal_transfer && !input.is_internal_transfer && was.transfer_pair_id) {
    await sb().from("exp_transactions").update({ transfer_pair_id: null }).eq("id", was.transfer_pair_id);
  }
  let applied = 0;
  if (input.rule_contains && (input.is_internal_transfer || input.category_id)) {
    const { error: ruleErr } = await sb().from("exp_rules").insert({
      name: input.rule_contains,
      priority: 100,
      is_active: true,
      description_contains: input.rule_contains,
      category_id: input.is_internal_transfer ? null : input.category_id,
      mark_internal: input.is_internal_transfer,
    });
    if (ruleErr) throw ruleErr;
    applied = await applyRulesToUncategorized();
  }
  revalidateExpenses();
  return { applied };
}

/** One category for many rows at once; internal transfers are skipped. */
export async function setTransactionsCategory(ids: string[], categoryId: string | null): Promise<number> {
  await requireAdmin();
  const list = [...new Set(ids)].map((id) => Uuid.parse(id));
  if (list.length === 0) return 0;
  if (list.length > 1000) throw new Error("Не больше 1000 транзакций за раз");
  const category_id = categoryId ? Uuid.parse(categoryId) : null;
  let updated = 0;
  for (let i = 0; i < list.length; i += 300) {
    const { data, error } = await sb()
      .from("exp_transactions")
      .update({ category_id, rule_id: null })
      .in("id", list.slice(i, i + 300))
      .eq("is_internal_transfer", false)
      .select("id");
    if (error) throw error;
    updated += data?.length ?? 0;
  }
  revalidateExpenses();
  return updated;
}

export async function setTransactionComment(id: string, comment: string) {
  await requireAdmin();
  Uuid.parse(id);
  const value = comment.trim().slice(0, 2000) || null;
  const { error } = await sb().from("exp_transactions").update({ comment: value }).eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

export async function setTransactionInternal(id: string, internal: boolean) {
  await requireAdmin();
  Uuid.parse(id);
  const patch = internal
    ? { is_internal_transfer: true }
    : { is_internal_transfer: false, transfer_pair_id: null };
  const { error } = await sb().from("exp_transactions").update(patch).eq("id", id);
  if (error) throw error;
  if (!internal) {
    await sb().from("exp_transactions").update({ transfer_pair_id: null }).eq("transfer_pair_id", id);
  }
  revalidateExpenses();
}

/* ─── internal transfers ────────────────────────────────────────────── */

export async function autoPairTransfers(): Promise<number> {
  await requireAdmin();
  const txs = await listAllExpTransactionsLight();
  const pairs = findTransferPairs(txs);
  for (const p of pairs) {
    const a = sb().from("exp_transactions").update({ is_internal_transfer: true, transfer_pair_id: p.income.id, category_id: null }).eq("id", p.expense.id);
    const b = sb().from("exp_transactions").update({ is_internal_transfer: true, transfer_pair_id: p.expense.id, category_id: null }).eq("id", p.income.id);
    const [ra, rb] = await Promise.all([a, b]);
    if (ra.error) throw ra.error;
    if (rb.error) throw rb.error;
  }
  revalidateExpenses();
  return pairs.length;
}


/* ─── fx rates ──────────────────────────────────────────────────────── */

export async function refreshFxMonth(month: string): Promise<FxSyncResult> {
  await requireAdmin();
  if (!isMonthKey(month)) throw new Error("Месяц в формате YYYY-MM");
  const res = await syncFxMonth(month);
  revalidateExpenses();
  return res;
}

export async function refreshFxMissing(): Promise<FxSyncResult[]> {
  await requireAdmin();
  const from = (await earliestTransactionMonth()) ?? addMonths(currentMonthKey(), -12);
  const res = await syncFxMissing(from);
  revalidateExpenses();
  return res;
}

export async function setFxManual(currency: string, month: string, formData: FormData) {
  const user = await requireAdmin();
  const cur = Currency.parse(currency);
  if (!isMonthKey(month)) throw new Error("Месяц в формате YYYY-MM");
  const parsed = FxRate.shape.rate_to_usd.safeParse(formData.get("rate"));
  if (!parsed.success || parsed.data <= 0) throw new Error("Курс должен быть положительным числом");
  const { data: existing, error: readErr } = await sb()
    .from("fx_rates")
    .select("auto_rate")
    .eq("currency", cur)
    .eq("month", `${month}-01`)
    .maybeSingle();
  if (readErr) throw readErr;
  const { error } = await sb().from("fx_rates").upsert(
    {
      currency: cur,
      month: `${month}-01`,
      rate_to_usd: parsed.data,
      auto_rate: (existing as { auto_rate?: number | null } | null)?.auto_rate ?? null,
      is_manual: true,
      source: "manual",
      updated_by: user.email,
    },
    { onConflict: "currency,month" },
  );
  if (error) throw error;
  revalidateExpenses();
}

export async function clearFxManual(currency: string, month: string) {
  await requireAdmin();
  const cur = Currency.parse(currency);
  if (!isMonthKey(month)) throw new Error("Месяц в формате YYYY-MM");
  const { data: existing, error: readErr } = await sb()
    .from("fx_rates")
    .select("auto_rate")
    .eq("currency", cur)
    .eq("month", `${month}-01`)
    .maybeSingle();
  if (readErr) throw readErr;
  const auto = (existing as { auto_rate?: number | null } | null)?.auto_rate ?? null;
  const q = sb().from("fx_rates");
  const { error } = auto
    ? await q.update({ rate_to_usd: auto, is_manual: false, source: "nbp" }).eq("currency", cur).eq("month", `${month}-01`)
    : await q.delete().eq("currency", cur).eq("month", `${month}-01`);
  if (error) throw error;
  revalidateExpenses();
}

/* ─── balances ──────────────────────────────────────────────────────── */

export async function upsertBalance(accountId: string, month: string, formData: FormData) {
  const user = await requireAdmin();
  Uuid.parse(accountId);
  if (!isMonthKey(month)) throw new Error("Месяц в формате YYYY-MM");
  const raw = (formData.get("balance") as string | null)?.trim() ?? "";
  if (raw === "") {
    const { error } = await sb().from("exp_balances").delete().eq("account_id", accountId).eq("month", `${month}-01`);
    if (error) throw error;
  } else {
    const parsed = ExpBalance.shape.balance.safeParse(raw);
    if (!parsed.success) throw new Error("Введи число");
    const { error } = await sb().from("exp_balances").upsert(
      { account_id: accountId, month: `${month}-01`, balance: parsed.data, source: "manual", import_id: null, updated_by: user.email },
      { onConflict: "account_id,month" },
    );
    if (error) throw error;
  }
  revalidateExpenses();
}

/* ─── amortization ──────────────────────────────────────────────────── */

export async function setTransactionAmortization(id: string, months: number | null, fromMonth: string | null) {
  await requireAdmin();
  Uuid.parse(id);
  if (months === null) {
    const { error } = await sb()
      .from("exp_transactions")
      .update({ amortize_months: null, amortize_from: null })
      .eq("id", id);
    if (error) throw error;
    revalidateExpenses();
    return;
  }
  if (!Number.isInteger(months) || months < 1 || months > 120) throw new Error("Срок разноски — от 1 до 120 месяцев");
  if (!fromMonth || !isMonthKey(fromMonth)) throw new Error("Месяц начала в формате YYYY-MM");
  const { data: tx, error: readErr } = await sb()
    .from("exp_transactions")
    .select("direction, is_internal_transfer")
    .eq("id", id)
    .maybeSingle();
  if (readErr) throw readErr;
  const row = tx as { direction?: string; is_internal_transfer?: boolean } | null;
  if (!row) throw new Error("Транзакция не найдена");
  if (row.direction !== "expense" || row.is_internal_transfer) throw new Error("Разносить можно только расход, не внутренний перевод");
  const { error } = await sb()
    .from("exp_transactions")
    .update({ amortize_months: months, amortize_from: `${fromMonth}-01` })
    .eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

/* ─── staff ─────────────────────────────────────────────────────────── */

function staffFields(formData: FormData) {
  return {
    person_name: (formData.get("person_name") as string | null)?.trim(),
    employment_type: formData.get("employment_type") || "staff",
    legal_entity: formData.get("legal_entity"),
    gross_monthly: formData.get("gross_monthly") ?? 0,
    currency: formData.get("currency") || "USD",
    start_date: formData.get("start_date"),
    end_date: optStr(formData.get("end_date")),
    dev_name: optStr(formData.get("dev_name")),
    notes: optStr(formData.get("notes")),
  };
}

export async function createExpStaff(formData: FormData) {
  await requireAdmin();
  const parsed = ExpStaffInsert.safeParse(staffFields(formData));
  if (!parsed.success) throw new Error("Проверь имя, юрлицо, сумму и дату начала");
  if (parsed.data.end_date && parsed.data.end_date < parsed.data.start_date) throw new Error("Дата увольнения раньше даты начала");
  const { error } = await sb().from("exp_staff").insert(parsed.data);
  if (error) throw error;
  revalidateExpenses();
}

export async function updateExpStaff(id: string, formData: FormData) {
  await requireAdmin();
  Uuid.parse(id);
  const parsed = ExpStaffUpdate.safeParse(staffFields(formData));
  if (!parsed.success) throw new Error("Проверь поля сотрудника");
  if (parsed.data.end_date && parsed.data.start_date && parsed.data.end_date < parsed.data.start_date) throw new Error("Дата увольнения раньше даты начала");
  const { error } = await sb().from("exp_staff").update(parsed.data).eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

export async function deleteExpStaff(id: string) {
  await requireAdmin();
  Uuid.parse(id);
  const { error } = await sb().from("exp_staff").delete().eq("id", id);
  if (error) throw error;
  revalidateExpenses();
}

/** Bring selected developers from the Projects registry into exp_staff (salary there is USD/month). */
export async function importStaffFromRegistry(formData: FormData) {
  await requireAdmin();
  const names = formData.getAll("dev_name").map((v) => String(v).trim()).filter(Boolean);
  if (names.length === 0) throw new Error("Никто не выбран");
  const entity = LegalEntity.parse(formData.get("legal_entity"));
  const startDate = String(formData.get("start_date") ?? "").trim() || `${currentMonthKey()}-01`;
  const candidates = await listDevRegistryCandidates();
  const byName = new Map(candidates.map((c) => [c.dev_name, c]));
  const rows = names
    .map((n) => byName.get(n))
    .filter((c): c is NonNullable<typeof c> => !!c)
    .map((c) =>
      ExpStaffInsert.parse({
        person_name: c.dev_name,
        employment_type: c.employment_type,
        legal_entity: entity,
        gross_monthly: c.salary,
        currency: "USD",
        start_date: startDate,
        end_date: null,
        dev_name: c.dev_name,
        notes: "Импорт из реестра разработчиков",
      }),
    );
  if (rows.length === 0) throw new Error("Выбранных имён нет в реестре");
  const { error } = await sb().from("exp_staff").insert(rows);
  if (error) throw error;
  revalidateExpenses();
  return rows.length;
}

/* ─── forecast overrides ────────────────────────────────────────────── */

export async function setForecastOverride(categoryId: string, month: string, formData: FormData) {
  const user = await requireAdmin();
  Uuid.parse(categoryId);
  if (!isMonthKey(month)) throw new Error("Месяц в формате YYYY-MM");
  const raw = (formData.get("amount") as string | null)?.trim() ?? "";
  if (raw === "") {
    const { error } = await sb().from("exp_forecast_overrides").delete().eq("category_id", categoryId).eq("month", `${month}-01`);
    if (error) throw error;
  } else {
    const parsed = ExpForecastOverride.shape.amount_usd.safeParse(raw);
    if (!parsed.success) throw new Error("Введи число");
    const { error } = await sb().from("exp_forecast_overrides").upsert(
      { category_id: categoryId, month: `${month}-01`, amount_usd: parsed.data, note: optStr(formData.get("note")), updated_by: user.email },
      { onConflict: "category_id,month" },
    );
    if (error) throw error;
  }
  revalidateExpenses();
}

/** Freeze the computed forecast of one future month as its plan (only cells without a manual value). */
export async function lockForecastMonth(month: string, values: Array<{ category_id: string; amount_usd: number }>) {
  const user = await requireAdmin();
  if (!isMonthKey(month)) throw new Error("Месяц в формате YYYY-MM");
  const rows = values
    .filter((v) => Uuid.safeParse(v.category_id).success && Number.isFinite(v.amount_usd))
    .map((v) => ({ category_id: v.category_id, month: `${month}-01`, amount_usd: Math.round(v.amount_usd * 100) / 100, note: "план зафиксирован", updated_by: user.email }));
  if (rows.length === 0) return 0;
  const { error } = await sb().from("exp_forecast_overrides").upsert(rows, { onConflict: "category_id,month", ignoreDuplicates: true });
  if (error) throw error;
  revalidateExpenses();
  return rows.length;
}

/* ─── manual payroll ────────────────────────────────────────────────── */

/** Upserts the month's manual payroll (USD) per legal entity; an empty cell removes its entry. */
export async function savePayrollMonth(raw: unknown): Promise<{ saved: number; removed: number }> {
  const user = await requireAdmin();
  const parsed = PayrollMonthInput.safeParse(raw);
  if (!parsed.success) throw new Error("Проверь суммы: только числа, без отрицательных");
  const { month, entries } = parsed.data;
  const [categories, accounts] = await Promise.all([listExpCategories(), listExpAccounts()]);
  const columns = new Map(payrollColumns(categories).map((c) => [c.id, c]));
  if (entries.some((x) => !columns.has(x.category_id))) throw new Error("Категория не из «Затраты на оплату труда» — обнови страницу");
  if (entries.some((x) => x.amount && columns.get(x.category_id)!.shared !== (x.entity === "all"))) {
    throw new Error("Фриланс вносится одной суммой в строке «Все юрлица», остальное — по юрлицам");
  }
  const byEntity = payrollAccounts(accounts);

  for (const e of new Set(entries.filter((x) => x.amount).map((x) => x.entity))) {
    if (byEntity.has(e)) continue;
    const { data, error } = await sb()
      .from("exp_accounts")
      .insert({ name: payrollAccountName(e), kind: "bank", legal_entity: e === "all" ? null : e, currency: "USD", is_active: false, notes: "Технический счёт: ФОТ, внесённый вручную на вкладке «ФОТ» (USD)." })
      .select("*")
      .single();
    if (error) throw error;
    byEntity.set(e, ExpAccount.parse(data));
  }

  const upserts: Array<Record<string, unknown>> = [];
  let removed = 0;
  for (const x of entries) {
    const account = byEntity.get(x.entity);
    const dedup_hash = payrollDedupHash(month, x.category_id);
    if (!x.amount) {
      if (!account) continue;
      const { count, error } = await sb()
        .from("exp_transactions")
        .delete({ count: "exact" })
        .eq("account_id", account.id)
        .eq("dedup_hash", dedup_hash);
      if (error) throw error;
      removed += count ?? 0;
      continue;
    }
    if (!account) continue;
    const name = categories.find((c) => c.id === x.category_id)?.name ?? "";
    upserts.push({
      account_id: account.id,
      source: "manual",
      tx_date: `${month}-01`,
      amount: Math.round(x.amount * 100) / 100,
      direction: "expense",
      currency: "USD",
      description: `ФОТ вручную · ${name} · ${month}`,
      category_id: x.category_id,
      dedup_hash,
      created_by: user.email,
    });
  }
  if (upserts.length) {
    const { error } = await sb().from("exp_transactions").upsert(upserts, { onConflict: "account_id,dedup_hash" });
    if (error) throw error;
  }
  revalidateExpenses();
  return { saved: upserts.length, removed };
}

