-- expenses_v1 — additive schema for the Expenses module (PLT-20, stage 1).
-- Applied to the live project via Supabase MCP apply_migration; this file is
-- the versioned copy of exactly that SQL.

create table public.exp_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  bank text,
  kind text not null default 'bank'
    check (kind in ('bank','personal','cash','crypto','paypal','payoneer','upwork','stripe')),
  holder text,
  legal_entity text not null
    check (legal_entity in ('interexy_us','interexy_pl','interexy_uae','interexy_by')),
  currency text not null
    check (currency in ('USD','EUR','PLN','AED','BYN','USDT')),
  parser_kind text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.exp_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.exp_categories(id) on delete restrict,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  is_payroll boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index exp_categories_parent_name_key
  on public.exp_categories (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), name);
create index exp_categories_parent_idx on public.exp_categories (parent_id);

create table public.exp_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  priority integer not null default 100,
  is_active boolean not null default true,
  account_id uuid references public.exp_accounts(id) on delete set null,
  direction text check (direction is null or direction in ('expense','income')),
  description_contains text,
  counterparty_contains text,
  amount_min numeric(14,2),
  amount_max numeric(14,2),
  category_id uuid references public.exp_categories(id) on delete cascade,
  mark_internal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (category_id is not null or mark_internal)
);
create index exp_rules_priority_idx on public.exp_rules (is_active, priority);

create table public.exp_imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.exp_accounts(id) on delete restrict,
  file_name text not null,
  file_hash text not null,
  storage_path text,
  status text not null default 'preview' check (status in ('preview','committed')),
  period_from date,
  period_to date,
  staged jsonb,
  row_count integer not null default 0,
  inserted_count integer not null default 0,
  duplicate_count integer not null default 0,
  uncategorized_count integer not null default 0,
  closing_balance numeric(14,2),
  closing_balance_source text
    check (closing_balance_source is null or closing_balance_source in ('statement','manual')),
  imported_by text,
  created_at timestamptz not null default now(),
  committed_at timestamptz
);
create index exp_imports_account_idx on public.exp_imports (account_id, created_at desc);

create table public.exp_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.exp_accounts(id) on delete restrict,
  import_id uuid references public.exp_imports(id) on delete set null,
  source text not null default 'import' check (source in ('import','manual')),
  tx_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  direction text not null check (direction in ('expense','income')),
  currency text not null
    check (currency in ('USD','EUR','PLN','AED','BYN','USDT')),
  description text not null default '',
  counterparty text,
  operation_ref text,
  category_id uuid references public.exp_categories(id) on delete set null,
  rule_id uuid references public.exp_rules(id) on delete set null,
  comment text,
  is_internal_transfer boolean not null default false,
  transfer_pair_id uuid references public.exp_transactions(id) on delete set null,
  amortize_months smallint
    check (amortize_months is null or (amortize_months between 1 and 120)),
  amortize_from date,
  dedup_hash text not null,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, dedup_hash),
  check ((amortize_months is null) = (amortize_from is null))
);
create index exp_transactions_account_date_idx on public.exp_transactions (account_id, tx_date);
create index exp_transactions_date_idx on public.exp_transactions (tx_date);
create index exp_transactions_category_idx on public.exp_transactions (category_id);
create index exp_transactions_import_idx on public.exp_transactions (import_id);

create table public.exp_transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.exp_transactions(id) on delete cascade,
  category_id uuid not null references public.exp_categories(id) on delete restrict,
  share numeric(7,6) not null check (share > 0 and share <= 1),
  note text,
  created_at timestamptz not null default now(),
  unique (transaction_id, category_id)
);

create table public.fx_rates (
  currency text not null
    check (currency in ('USD','EUR','PLN','AED','BYN','USDT')),
  month date not null check (extract(day from month) = 1),
  rate_to_usd numeric(18,8) not null check (rate_to_usd > 0),
  auto_rate numeric(18,8),
  is_manual boolean not null default false,
  source text not null default 'nbp',
  sample_count integer,
  fetched_at timestamptz,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (currency, month)
);

create table public.exp_balances (
  account_id uuid not null references public.exp_accounts(id) on delete restrict,
  month date not null check (extract(day from month) = 1),
  balance numeric(14,2) not null,
  source text not null default 'manual' check (source in ('statement','manual')),
  import_id uuid references public.exp_imports(id) on delete set null,
  note text,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (account_id, month)
);

create table public.exp_staff (
  id uuid primary key default gen_random_uuid(),
  person_name text not null,
  employment_type text not null check (employment_type in ('staff','freelancer')),
  legal_entity text not null
    check (legal_entity in ('interexy_us','interexy_pl','interexy_uae','interexy_by')),
  gross_monthly numeric(14,2) not null default 0,
  currency text not null
    check (currency in ('USD','EUR','PLN','AED','BYN','USDT')),
  start_date date not null,
  end_date date,
  dev_name text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

create table public.exp_forecast_overrides (
  category_id uuid not null references public.exp_categories(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount_usd numeric(14,2) not null,
  note text,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (category_id, month)
);

create trigger exp_accounts_touch_updated_at before update on public.exp_accounts
  for each row execute function public.touch_updated_at();
create trigger exp_categories_touch_updated_at before update on public.exp_categories
  for each row execute function public.touch_updated_at();
create trigger exp_rules_touch_updated_at before update on public.exp_rules
  for each row execute function public.touch_updated_at();
create trigger exp_transactions_touch_updated_at before update on public.exp_transactions
  for each row execute function public.touch_updated_at();
create trigger fx_rates_touch_updated_at before update on public.fx_rates
  for each row execute function public.touch_updated_at();
create trigger exp_balances_touch_updated_at before update on public.exp_balances
  for each row execute function public.touch_updated_at();
create trigger exp_staff_touch_updated_at before update on public.exp_staff
  for each row execute function public.touch_updated_at();
create trigger exp_forecast_overrides_touch_updated_at before update on public.exp_forecast_overrides
  for each row execute function public.touch_updated_at();

alter table public.exp_accounts enable row level security;
alter table public.exp_categories enable row level security;
alter table public.exp_rules enable row level security;
alter table public.exp_imports enable row level security;
alter table public.exp_transactions enable row level security;
alter table public.exp_transaction_splits enable row level security;
alter table public.fx_rates enable row level security;
alter table public.exp_balances enable row level security;
alter table public.exp_staff enable row level security;
alter table public.exp_forecast_overrides enable row level security;
