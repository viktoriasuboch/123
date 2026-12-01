-- expenses_payroll_flags — manual payroll (PLT-20): category flags for analytics. Additive only.
-- excluded_from_expenses: transactions stay visible but never count as an expense (bank payroll payouts).
-- statement_share: part of a statement (source = 'import') transaction that counts as an expense
-- (ФСЗН: 34/35 — the employee 1% is already inside the manually entered gross).

alter table public.exp_categories
  add column if not exists excluded_from_expenses boolean not null default false;

alter table public.exp_categories
  add column if not exists statement_share numeric(7,6)
  check (statement_share is null or (statement_share > 0 and statement_share <= 1));
