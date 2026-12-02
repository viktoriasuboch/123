-- Manual payroll (PLT-20, 2026-12-01). Requires migration 20261201120000_expenses_payroll_flags.
-- Gross / bonuses / social package are entered by hand on the «ФОТ» tab (USD, per legal entity) into
-- technical accounts «ФОТ вручную · …». Bank payroll payouts go to «ФОТ из выписок»: visible, not an expense.
-- Idempotent.

insert into public.exp_categories (name, parent_id, sort_order, excluded_from_expenses)
select 'ФОТ из выписок', null, 65, true
where not exists (select 1 from public.exp_categories where parent_id is null and name = 'ФОТ из выписок');

update public.exp_categories c set statement_share = 0.971429
from public.exp_categories p
where c.parent_id = p.id and p.name = 'Налоги' and c.name = 'ФСЗН' and c.statement_share is null;

insert into public.exp_accounts (name, kind, legal_entity, currency, is_active, sort_order, notes)
select v.name, 'bank', v.entity, 'USD', false, v.sort, 'Технический счёт: ФОТ, внесённый вручную на вкладке «ФОТ» (USD).'
from (values
  ('ФОТ вручную · USA', 'interexy_us', 120),
  ('ФОТ вручную · Poland', 'interexy_pl', 130),
  ('ФОТ вручную · UAE', 'interexy_uae', 140),
  ('ФОТ вручную · BY', 'interexy_by', 150)
) as v(name, entity, sort)
where not exists (select 1 from public.exp_accounts a where a.name = v.name);

with fot as (select id from public.exp_categories where parent_id is null and name = 'ФОТ из выписок'),
pay as (
  select c.id from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
  where p.name = 'Затраты на оплату труда' and c.name in ('Зарплата', 'Соц. пакет')
)
update public.exp_rules r set category_id = (select id from fot), updated_at = now()
where r.category_id in (select id from pay)
  and (r.category_id = (select c.id from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
                        where p.name = 'Затраты на оплату труда' and c.name = 'Зарплата')
       or r.name in ('Альфа · материальная помощь', 'Альфа · компенсация транспорта'));

with fot as (select id from public.exp_categories where parent_id is null and name = 'ФОТ из выписок'),
pay as (
  select c.id from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
  where p.name = 'Затраты на оплату труда' and c.name in ('Зарплата', 'Соц. пакет')
)
update public.exp_transactions t set category_id = (select id from fot), updated_at = now()
where t.source = 'import'
  and t.category_id in (select id from pay)
  and t.description not ilike '%Charges%';

-- 2026-12-01, step 2 (owner: the whole «Затраты на оплату труда» is entered by hand):
-- Фриланс and Партнеры payouts from statements also go to «ФОТ из выписок».
with fot as (select id from public.exp_categories where parent_id is null and name = 'ФОТ из выписок'),
src as (
  select c.id from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
  where p.is_payroll and c.name in ('Фриланс', 'Партнеры')
)
update public.exp_rules set category_id = (select id from fot), updated_at = now()
where category_id in (select id from src);

with fot as (select id from public.exp_categories where parent_id is null and name = 'ФОТ из выписок'),
src as (
  select c.id from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
  where p.is_payroll and c.name in ('Фриланс', 'Партнеры')
)
update public.exp_transactions set category_id = (select id from fot), updated_at = now()
where source = 'import' and category_id in (select id from src);

-- 2026-12-02 (owner): from LegionTD only «Сервисы» counts; team payouts (Команда) are payroll entered by hand.
update public.exp_categories c set excluded_from_expenses = true, updated_at = now()
from public.exp_categories p
where c.parent_id = p.id and p.name = 'LegionTD' and p.parent_id is null and c.name <> 'Сервисы';
