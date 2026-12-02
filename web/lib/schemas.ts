import { z } from "zod";

/* ─── primitives ────────────────────────────────────────────────────── */
export const Uuid = z.string().uuid();
/** Russian month name as stored in DB ("Январь"…"Декабрь") */
export const MonthName = z.string().min(1).max(20);
export const Year = z.coerce.number().int().min(2020).max(2100);
export const ISODate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")
  .nullable()
  .optional();

/* ─── people / entries (leadgen) ─────────────────────────────────────── */
export const Person = z.object({
  id: Uuid,
  name: z.string().min(1).max(100),
  sort_order: z.number().int().nullable().optional(),
});
export type Person = z.infer<typeof Person>;

export const Entry = z.object({
  id: Uuid,
  person_id: Uuid,
  month: MonthName,
  year: Year.nullable(),
  cat: z.string().max(50),
  name: z.string().max(200),
  comment: z.string().max(1000).nullable().optional(),
  bonus: z.coerce.number(),
  sort_order: z.number().int().nullable().optional(),
});
export type Entry = z.infer<typeof Entry>;

/* ─── deals ──────────────────────────────────────────────────────────── */
export const DealType = z.enum(["sql", "qualified", "closed"]).catch("sql");
export const Deal = z.object({
  id: Uuid,
  project: z.string().max(200),
  leadgen: z.string().max(100).nullable().optional(),
  month: MonthName,
  year: Year.nullable(),
  bonus: z.coerce.number(),
  revenue: z.coerce.string().nullable().optional(),
  comment: z.string().max(1000).nullable().optional(),
  deal_type: DealType.optional(),
  created_at: z.string().optional(),
});
export type Deal = z.infer<typeof Deal>;

export const DealInsert = Deal.omit({ id: true, created_at: true });
export const DealUpdate = DealInsert.partial();

/* ─── salaries ───────────────────────────────────────────────────────── */
export const Salary = z.object({
  id: Uuid,
  leadgen_name: z.string().max(100),
  month: MonthName,
  year: Year,
  gross: z.coerce.number(),
  total: z.coerce.number(),
});
export type Salary = z.infer<typeof Salary>;

/* ─── project_revenues ───────────────────────────────────────────────── */
export const ProjectRevenue = z.object({
  id: Uuid,
  project_name: z.string().max(200),
  month: MonthName,
  year: Year.nullable(),
  amount: z.coerce.number(),
  note: z.string().max(1000).nullable().optional(),
  created_at: z.string().optional(),
});
export type ProjectRevenue = z.infer<typeof ProjectRevenue>;

export const ProjectRevenueInsert = ProjectRevenue.omit({
  id: true,
  created_at: true,
});

/* ─── projects + members + events ────────────────────────────────────── */
export const ProjectStatus = z
  .enum(["active", "support", "paused", "completed"])
  .catch("active");

export const BillingMode = z.enum(["fixed", "tm"]).catch("fixed");

/** Why a project ended. Stored as a code; labels live next to it so the
 *  dialog, badges and dashboard stats share one list. */
export const CompletionReason = z.enum([
  "delivered",
  "budget_ended",
  "in_house",
  "competitor",
  "dissatisfied",
  "client_closed",
  "pause_no_return",
  "unpaid_debt",
  "other",
]);
export type CompletionReasonValue = z.infer<typeof CompletionReason>;

export const COMPLETION_REASON_LABEL: Record<CompletionReasonValue, string> = {
  delivered: "Проект успешно сдан",
  budget_ended: "У клиента закончился бюджет",
  in_house: "Клиент забрал разработку к себе",
  competitor: "Клиент ушёл к другому подрядчику",
  dissatisfied: "Клиент недоволен качеством / сроками",
  client_closed: "Бизнес или продукт клиента закрылся",
  pause_no_return: "Пауза без возобновления",
  unpaid_debt: "Долг: не платит, закрыто до оплаты",
  other: "Другое",
};

export const Project = z.object({
  id: Uuid,
  name: z.string().min(1).max(200),
  status: ProjectStatus.optional(),
  start_date: ISODate,
  expected_duration: z.string().max(100).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  payment_terms: z.string().max(2000).nullable().optional(),
  manager_emails: z.string().max(2000).nullable().optional(),
  completion_reason: CompletionReason.nullable().optional(),
  completion_note: z.string().max(2000).nullable().optional(),
  completed_at: ISODate,
  created_at: z.string().optional(),
});
export type Project = z.infer<typeof Project>;

export const ProjectInsert = Project.omit({ id: true, created_at: true });
export const ProjectUpdate = ProjectInsert.partial();

export const EmploymentType = z.enum(["staff", "freelancer"]).catch("freelancer");

/** Number from a form field — tolerates a decimal comma ("40,5"). */
const Decimal = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(",", ".").trim() : v),
  z.coerce.number(),
);

export const ProjectMember = z.object({
  id: Uuid,
  project_id: Uuid,
  dev_name: z.string().max(120),
  role: z.string().max(80).nullable().optional(),
  employment_type: EmploymentType.optional(),
  buy_rate: Decimal.default(0),
  sell_rate: Decimal.default(0),
  salary: Decimal.default(0),
  hours_load: Decimal.default(0),
  dev_start_date: ISODate,
  dev_end_date: ISODate,
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
  group_label: z.string().max(80).nullable().optional(),
  proxy_role: z.enum(["face", "worker"]).nullable().optional(),
  proxy_bonus: z.coerce.number().nullable().optional(),
  billing_mode: BillingMode.optional(),
  created_at: z.string().optional(),
});
export type ProjectMember = z.infer<typeof ProjectMember>;

export const ProjectMemberInsert = ProjectMember.omit({
  id: true,
  created_at: true,
});

export const EventType = z.enum([
  "note",
  "rate_change",
  "join",
  "leave",
  "status_change",
]).catch("note");

export const ProjectEvent = z.object({
  id: Uuid,
  project_id: Uuid,
  event_type: EventType.optional(),
  description: z.string().max(2000).nullable().optional(),
  comment: z.string().max(2000).nullable().optional(),
  created_at: z.string().optional(),
});
export type ProjectEvent = z.infer<typeof ProjectEvent>;

export const ProjectEventInsert = ProjectEvent.omit({
  id: true,
  created_at: true,
});

/* ─── invoices ───────────────────────────────────────────────────────── */
export const InvoiceFrequency = z
  .enum(["monthly", "quarterly", "weekly", "biweekly", "once"])
  .catch("monthly");
export const InvoiceStatus = z
  .enum(["to_issue", "issued", "paid", "cancelled"])
  .catch("to_issue");

export const InvoiceTemplate = z.object({
  id: Uuid,
  project_id: Uuid,
  client_name: z.string().min(1).max(200),
  description: z.string().max(1000).nullable().optional(),
  amount: z.coerce.number(),
  currency: z.string().min(1).max(8).default("USD"),
  frequency: InvoiceFrequency.optional(),
  issue_day: z.coerce.number().int().min(1).max(28).nullable().optional(),
  payment_terms_days: z.coerce.number().int().min(0).default(14),
  next_issue_date: ISODate,
  last_issued_at: z.string().nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().max(2000).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type InvoiceTemplate = z.infer<typeof InvoiceTemplate>;

export const InvoiceTemplateInsert = InvoiceTemplate.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const InvoiceTemplateUpdate = InvoiceTemplateInsert.partial();

export const Invoice = z.object({
  id: Uuid,
  template_id: Uuid.nullable().optional(),
  project_id: Uuid,
  client_name: z.string().min(1).max(200),
  invoice_number: z.string().max(80).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  planned_amount: z.coerce.number().nullable().optional(),
  amount: z.coerce.number(),
  currency: z.string().min(1).max(8).default("USD"),
  status: InvoiceStatus.optional(),
  scheduled_date: ISODate,
  issue_date: ISODate,
  due_date: ISODate,
  paid_date: ISODate,
  paid_amount: z.coerce.number().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type Invoice = z.infer<typeof Invoice>;

export const InvoiceInsert = Invoice.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const InvoiceUpdate = InvoiceInsert.partial();

/* ─── document reminders ─────────────────────────────────────────── */
export const DocumentReminder = z.object({
  id: Uuid,
  project_id: Uuid,
  name: z.string().min(1).max(200),
  description: z.string().max(1000).nullable().optional(),
  expected_day: z.coerce.number().int().min(1).max(28),
  recurring: z.boolean().optional(),
  last_received_at: z.string().nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().max(2000).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type DocumentReminder = z.infer<typeof DocumentReminder>;

export const DocumentReminderInsert = DocumentReminder.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const DocumentReminderUpdate = DocumentReminderInsert.partial();

/* ─── developer_status ───────────────────────────────────────────────── */
export const DevStatus = z.object({
  dev_name: z.string().max(120),
  status: z.enum(["active", "inactive"]).default("active"),
  role: z.string().max(80).nullable().optional(),
  employment_type: EmploymentType.optional().nullable(),
  salary: z.coerce.number().nullable().optional(),
  default_hours_load: z.coerce.number().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  updated_at: z.string().optional(),
});
export type DevStatus = z.infer<typeof DevStatus>;

/* ─── expenses ───────────────────────────────────────────────────────── */
const ISODateRequired = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");
/** First day of a month, "YYYY-MM-01" — the grain of fx_rates, balances
 *  and forecasts. */
export const MonthStart = z
  .string()
  .regex(/^\d{4}-\d{2}-01$/, "expected YYYY-MM-01");

export const LegalEntity = z.enum([
  "interexy_us",
  "interexy_pl",
  "interexy_uae",
  "interexy_by",
]);
export type LegalEntityValue = z.infer<typeof LegalEntity>;
export const LEGAL_ENTITY_LABEL: Record<LegalEntityValue, string> = {
  interexy_us: "Interexy LLC (US)",
  interexy_pl: "Interexy Sp. z o.o. (PL)",
  interexy_uae: "Interexy IT Infrastructure LLC (UAE)",
  interexy_by: "Interexy (BY)",
};

export const Currency = z.enum(["USD", "EUR", "PLN", "AED", "BYN", "USDT"]);
export type CurrencyValue = z.infer<typeof Currency>;

export const AccountKind = z.enum([
  "bank",
  "personal",
  "cash",
  "crypto",
  "paypal",
  "payoneer",
  "upwork",
  "stripe",
]);
export type AccountKindValue = z.infer<typeof AccountKind>;
export const ACCOUNT_KIND_LABEL: Record<AccountKindValue, string> = {
  bank: "Банковский счёт",
  personal: "Личный счёт",
  cash: "Наличные",
  crypto: "Крипто-кошелёк",
  paypal: "PayPal",
  payoneer: "Payoneer",
  upwork: "Upwork",
  stripe: "Stripe",
};

export const TxDirection = z.enum(["expense", "income"]);
export type TxDirectionValue = z.infer<typeof TxDirection>;
export const TxSource = z.enum(["import", "manual"]);
export const ImportStatus = z.enum(["preview", "committed"]);
export const BalanceSource = z.enum(["statement", "manual"]);

export const ExpAccount = z.object({
  id: Uuid,
  name: z.string().min(1).max(120),
  bank: z.string().max(120).nullable().optional(),
  kind: AccountKind.default("bank"),
  holder: z.string().max(120).nullable().optional(),
  legal_entity: LegalEntity.nullable(),
  currency: Currency,
  parser_kind: z.string().max(40).nullable().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
  notes: z.string().max(2000).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type ExpAccount = z.infer<typeof ExpAccount>;
export const ExpAccountInsert = ExpAccount.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const ExpAccountUpdate = ExpAccountInsert.partial();

export const ExpCategory = z.object({
  id: Uuid,
  parent_id: Uuid.nullable().optional(),
  name: z.string().min(1).max(120),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
  is_payroll: z.boolean().optional(),
  default_amortize_months: z.coerce.number().int().min(1).max(120).nullable().optional(),
  excluded_from_expenses: z.boolean().optional(),
  statement_share: z.coerce.number().gt(0).max(1).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type ExpCategory = z.infer<typeof ExpCategory>;
export const ExpCategoryInsert = ExpCategory.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const ExpCategoryUpdate = ExpCategoryInsert.partial();

export const PayrollMonthInput = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  entries: z
    .array(
      z.object({
        entity: z.union([LegalEntity, z.literal("all")]),
        category_id: Uuid,
        amount: z.number().nonnegative().max(1e9).nullable(),
      }),
    )
    .max(120),
});
export type PayrollMonthInput = z.infer<typeof PayrollMonthInput>;

export const ExpRule = z.object({
  id: Uuid,
  name: z.string().min(1).max(160),
  priority: z.coerce.number().int().default(100),
  is_active: z.boolean().optional(),
  account_id: Uuid.nullable().optional(),
  direction: TxDirection.nullable().optional(),
  description_contains: z.string().max(200).nullable().optional(),
  counterparty_contains: z.string().max(200).nullable().optional(),
  amount_min: Decimal.nullable().optional(),
  amount_max: Decimal.nullable().optional(),
  category_id: Uuid.nullable().optional(),
  mark_internal: z.boolean().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type ExpRule = z.infer<typeof ExpRule>;
export const ExpRuleInsert = ExpRule.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const ExpRuleUpdate = ExpRuleInsert.partial();

export const ExpImport = z.object({
  id: Uuid,
  account_id: Uuid,
  file_name: z.string().min(1).max(260),
  file_hash: z.string().min(1).max(128),
  storage_path: z.string().max(400).nullable().optional(),
  status: ImportStatus.default("preview"),
  period_from: ISODate,
  period_to: ISODate,
  staged: z.unknown().nullable().optional(),
  row_count: z.number().int().default(0),
  inserted_count: z.number().int().default(0),
  duplicate_count: z.number().int().default(0),
  uncategorized_count: z.number().int().default(0),
  closing_balance: z.coerce.number().nullable().optional(),
  closing_balance_source: BalanceSource.nullable().optional(),
  imported_by: z.string().max(200).nullable().optional(),
  created_at: z.string().optional(),
  committed_at: z.string().nullable().optional(),
});
export type ExpImport = z.infer<typeof ExpImport>;

export const ExpTransaction = z.object({
  id: Uuid,
  account_id: Uuid,
  import_id: Uuid.nullable().optional(),
  source: TxSource.default("import"),
  tx_date: ISODateRequired,
  amount: Decimal,
  direction: TxDirection,
  currency: Currency,
  description: z.string().max(2000).default(""),
  counterparty: z.string().max(300).nullable().optional(),
  operation_ref: z.string().max(120).nullable().optional(),
  category_id: Uuid.nullable().optional(),
  rule_id: Uuid.nullable().optional(),
  comment: z.string().max(2000).nullable().optional(),
  is_internal_transfer: z.boolean().optional(),
  transfer_pair_id: Uuid.nullable().optional(),
  amortize_months: z.coerce.number().int().min(1).max(120).nullable().optional(),
  amortize_from: ISODate,
  dedup_hash: z.string().min(1).max(128),
  created_by: z.string().max(200).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type ExpTransaction = z.infer<typeof ExpTransaction>;
export const ExpTransactionInsert = ExpTransaction.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const ExpTransactionUpdate = ExpTransactionInsert.partial();

export const FxRate = z.object({
  currency: Currency,
  month: MonthStart,
  rate_to_usd: Decimal,
  auto_rate: z.coerce.number().nullable().optional(),
  is_manual: z.boolean().optional(),
  source: z.string().max(40).default("nbp"),
  sample_count: z.number().int().nullable().optional(),
  fetched_at: z.string().nullable().optional(),
  updated_by: z.string().max(200).nullable().optional(),
  updated_at: z.string().optional(),
});
export type FxRate = z.infer<typeof FxRate>;

export const ExpBalance = z.object({
  account_id: Uuid,
  month: MonthStart,
  balance: Decimal,
  source: BalanceSource.default("manual"),
  import_id: Uuid.nullable().optional(),
  note: z.string().max(500).nullable().optional(),
  updated_by: z.string().max(200).nullable().optional(),
  updated_at: z.string().optional(),
});
export type ExpBalance = z.infer<typeof ExpBalance>;

export const ExpStaff = z.object({
  id: Uuid,
  person_name: z.string().min(1).max(120),
  employment_type: z.enum(["staff", "freelancer"]),
  legal_entity: LegalEntity,
  gross_monthly: Decimal.default(0),
  currency: Currency,
  start_date: ISODateRequired,
  end_date: ISODate,
  dev_name: z.string().max(120).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type ExpStaff = z.infer<typeof ExpStaff>;
export const ExpStaffInsert = ExpStaff.omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export const ExpStaffUpdate = ExpStaffInsert.partial();

export const ExpForecastOverride = z.object({
  category_id: Uuid,
  month: MonthStart,
  amount_usd: Decimal,
  note: z.string().max(500).nullable().optional(),
  updated_by: z.string().max(200).nullable().optional(),
  updated_at: z.string().optional(),
});
export type ExpForecastOverride = z.infer<typeof ExpForecastOverride>;

/** One parsed statement row as held in `exp_imports.staged` between
 *  upload (preview) and commit. */
export const StagedTransaction = z.object({
  tx_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive(),
  direction: TxDirection,
  description: z.string(),
  counterparty: z.string().nullable(),
  operation_ref: z.string().nullable(),
  balance_after: z.number().nullable(),
  dedup_hash: z.string(),
  duplicate: z.boolean(),
  category_id: Uuid.nullable(),
  rule_id: Uuid.nullable(),
  is_internal_transfer: z.boolean(),
});
export type StagedTransaction = z.infer<typeof StagedTransaction>;

export const StagedPayload = z.object({
  rows: z.array(StagedTransaction),
  warnings: z.array(z.string()),
});
export type StagedPayload = z.infer<typeof StagedPayload>;

/** Edit dialog of one transaction: category, comment, internal flag and an optional rule to create from it. */
export const TxEditInput = z.object({
  category_id: Uuid.nullable(),
  comment: z.string().max(2000),
  is_internal_transfer: z.boolean(),
  rule_contains: z.string().trim().min(2).max(200).nullable(),
  tx_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  amount: z.number().positive().max(1e10).optional(),
});
export type TxEditInput = z.infer<typeof TxEditInput>;
